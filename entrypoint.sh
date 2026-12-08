#!/bin/bash

check_config_permissions () {
    # Check permissions. The loop reads from a process substitution (not a pipe) so that it runs in this shell
    # and "exit" stops the script, not only a subshell
    while IFS= read -r -d '' item
    do
        if [[ ! (-r "$item" && -w "$item") ]]
        then
            echo "Can't read/write configuration: $item"
            echo "Make sure that UID $(id -u) can read/write the"
            echo "configuration directory and all files therein."
            exit 1
        fi
    done < <(find /.airdcpp -print0)
}

init_config () {
    # If configuration doesn't exist, create defaults
    if [[ ! -r /.airdcpp/DCPlusPlus.xml ]]
    then
        cp /.default-config/* /.airdcpp
    fi

    # Remove unencrypted backup of WebServer.xml (not used anymore)
    rm -f /.airdcpp/WebServer.xml.bak
}

create_directories () {
    # Where emoticon packs for the web UI are put; ignored if it can't be created
    mkdir -p /.airdcpp/EmoPacks 2>/dev/null || true
}

validate_id () {
    # Check PUID/PGID values
    if [[ -z "${PUID}" || -z "${PGID}" ]]
    then
        echo "PUID and PGID variables must be set when container is run as root."
        exit 1
    fi
    if [[ ! "${PUID}" =~ ^[0-9]+$ || ! "${PGID}" =~ ^[0-9]+$ ]]
    then
        echo "PUID and PGID must be numbers."
        exit 1
    fi
    if [[ "${PUID}" -lt 101 || "${PGID}" -lt 101 ]]
    then
        echo "PUID must be >= 101 and PGID must be >= 101 due to existing IDs in the image."
        echo "If you need to use a lower ID, start container with --user <uid>:<gid> instead."
        exit 1
    fi
}

create_user_and_group () {
    # Create airdcpp user and group if needed
    if [[ "$(id -u airdcpp 2>/dev/null)" != "${PUID}" || "$(id -g airdcpp 2>/dev/null)" != "${PGID}" ]]
    then
        # The user first: a group can't be removed while it is the primary group of a user
        userdel airdcpp &>/dev/null
        groupdel airdcpp &>/dev/null
        groupadd -f -g ${PGID} airdcpp || exit 1
        useradd -u ${PUID} -g ${PGID} --no-create-home -s /usr/sbin/nologin airdcpp || exit 1
    fi
}

take_ownership () {
    # Set ownership of config files and make all files writable
    chown -R ${PUID}:${PGID} /.airdcpp
    chmod -R u+rw /.airdcpp
}

setup_auth () {
    # Which sign-in methods are available: simple (user name and password, the default), sso or all.
    # The daemon reads AUTH_MODE too (and refuses passwords in sso mode)
    AUTH_MODE="$(echo "${AUTH_MODE:-simple}" | tr '[:upper:]' '[:lower:]')"
    case "$AUTH_MODE" in
        simple|sso|all) ;;
        *)
            echo "AUTH_MODE must be simple, sso or all (not \"$AUTH_MODE\")."
            exit 1
            ;;
    esac
    export AUTH_MODE

    if [[ "$AUTH_MODE" == "simple" ]]
    then
        return
    fi

    local missing=""
    for name in SSO_ISSUER SSO_CLIENT_ID SSO_PUBLIC_URL
    do
        if [[ -z "${!name}" ]]
        then
            missing="$missing $name"
        fi
    done
    if [[ -n "$missing" ]]
    then
        echo "AUTH_MODE=$AUTH_MODE needs these settings:$missing"
        exit 1
    fi

    # The daemon passes the requests for /sso on to the helper, so the address has to end with it
    local path="${SSO_PUBLIC_URL%/}"
    if [[ "$path" != */sso ]]
    then
        echo "SSO_PUBLIC_URL must be the address of the web UI followed by /sso, for example https://dc.example.com/sso"
        exit 1
    fi

    # The key that the daemon and the SSO helper share. A new one on every start (tokens live for a minute)
    AIRDCPP_SSO_SECRET="$(openssl rand -hex 32)" || exit 1
    export AIRDCPP_SSO_SECRET
}

start_sso () {
    # The SSO helper is restarted if it stops. It is run as the same user as the daemon
    if [[ "$AUTH_MODE" == "simple" ]]
    then
        return
    fi

    if [[ "$(id -u)" -ne 0 ]]
    then
        ( while true; do node /sso/sso.mjs; sleep 5; done ) &
    else
        ( while true; do runuser -u airdcpp -g airdcpp -- node /sso/sso.mjs; sleep 5; done ) &
    fi
}

if [[ ! -z "$LOG_STARTUP" ]]
then
    set -x
fi

if [[ ! -z "$UMASK" ]]
then
    if [[ ! "$UMASK" =~ ^0?[0-7]{1,3}$ ]]
    then
        echo "The umask value $UMASK is not valid. It must be an octal number such as 0022 (or 22 without leading 0)"
        exit 1
    fi
    umask $UMASK
fi

if [[ "$container" == "podman" ]] || [[ "$(id -u)" -ne 0 ]]
then
    # Container is run as a normal user or with podman
    check_config_permissions
    init_config
    create_directories
    setup_auth
    start_sso

    # Start airdcppd
    exec /airdcpp-webclient/airdcppd "$@"
else
    # Container is run as root
    validate_id
    create_user_and_group
    create_directories
    # The default configuration is copied before the ownership is set, so that the copied files belong to PUID too
    init_config
    take_ownership
    setup_auth
    start_sso

    # Start airdcppd
    exec runuser -u airdcpp -g airdcpp -- /airdcpp-webclient/airdcppd "$@"
fi
