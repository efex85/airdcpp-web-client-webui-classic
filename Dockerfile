# syntax=docker/dockerfile:1

# The image is based on Debian, for building and for running the daemon. The web UI is the Classic UI in
# webui-classic/. Build with ./build.sh, or:  docker build -t airdcpp-web-client-webui-classic .
# The release is named (rather than "stable-slim") so that a new Debian release doesn't change the build by itself.
ARG distro=trixie-slim

# --- Stage 1: build the web UI (its source is in this repository) ---
FROM node:24-trixie-slim AS webui-build
WORKDIR /webui-classic
COPY webui-classic/package.json webui-classic/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY webui-classic/ ./
RUN npm run build

# --- Stage 2: build the daemon from source with the patches of this repository applied ---
# daemon-hubcommands.patch (hub user commands), daemon-system-uptime.patch (system uptime for the Home page),
# daemon-user-data.patch (syncing web UI data between devices), daemon-emoticon-packs.patch (emoticon packs from the
# configuration directory), daemon-failed-connections.patch (failed transfers don't stay in the transfer list),
# daemon-adl-search.patch (ADL Search, and a crash fix for file lists), daemon-hub-reconnect.patch (a crash fix
# for hub reconnects), daemon-favorite-users.patch (favorite users), daemon-pm-mention.patch (your own
# messages in an encrypted private chat don't count as mentions) and daemon-sso.patch (single sign-on, see the
# AUTH_MODE setting) and daemon-extension-sha1.patch (checksum of downloaded extensions) were made against this exact
# upstream commit (2.14.1b-91) and are applied in this order.
FROM debian:${distro} AS daemon-build
ARG daemon_repo="https://github.com/airdcpp-web/airdcpp-webclient.git"
ARG daemon_ref="e330cf88efaeea67768630b5c888dfd989563cdc"

RUN export DEBIAN_FRONTEND=noninteractive \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential cmake git python3 pkg-config ca-certificates \
        libbz2-dev zlib1g-dev libssl-dev libminiupnpc-dev libnatpmp-dev libtbb-dev \
        libmaxminddb-dev libleveldb-dev nlohmann-json3-dev \
        libboost-dev libboost-regex-dev libboost-thread-dev libboost-system-dev \
    && rm -rf /var/lib/apt/lists/*

# A full clone is needed: the version string is generated with "git describe --tags"
WORKDIR /daemon
RUN git clone ${daemon_repo} . \
    && git checkout -q ${daemon_ref}

COPY daemon-hubcommands.patch /tmp/daemon-hubcommands.patch
RUN git apply --check /tmp/daemon-hubcommands.patch && git apply /tmp/daemon-hubcommands.patch
COPY daemon-system-uptime.patch /tmp/daemon-system-uptime.patch
RUN git apply --check /tmp/daemon-system-uptime.patch && git apply /tmp/daemon-system-uptime.patch
COPY daemon-user-data.patch /tmp/daemon-user-data.patch
RUN git apply --check /tmp/daemon-user-data.patch && git apply /tmp/daemon-user-data.patch
COPY daemon-emoticon-packs.patch /tmp/daemon-emoticon-packs.patch
RUN git apply --check /tmp/daemon-emoticon-packs.patch && git apply /tmp/daemon-emoticon-packs.patch
COPY daemon-failed-connections.patch /tmp/daemon-failed-connections.patch
RUN git apply --check /tmp/daemon-failed-connections.patch && git apply /tmp/daemon-failed-connections.patch
COPY daemon-adl-search.patch /tmp/daemon-adl-search.patch
RUN git apply --check /tmp/daemon-adl-search.patch && git apply /tmp/daemon-adl-search.patch
COPY daemon-hub-reconnect.patch /tmp/daemon-hub-reconnect.patch
RUN git apply --check /tmp/daemon-hub-reconnect.patch && git apply /tmp/daemon-hub-reconnect.patch
COPY daemon-favorite-users.patch /tmp/daemon-favorite-users.patch
RUN git apply --check /tmp/daemon-favorite-users.patch && git apply /tmp/daemon-favorite-users.patch
COPY daemon-pm-mention.patch /tmp/daemon-pm-mention.patch
RUN git apply --check /tmp/daemon-pm-mention.patch && git apply /tmp/daemon-pm-mention.patch
COPY daemon-sso.patch /tmp/daemon-sso.patch
RUN git apply --check /tmp/daemon-sso.patch && git apply /tmp/daemon-sso.patch
COPY daemon-extension-sha1.patch /tmp/daemon-extension-sha1.patch
RUN git apply --check /tmp/daemon-extension-sha1.patch && git apply /tmp/daemon-extension-sha1.patch

# The version string normally ends with the suffix that git adds to a modified tree ("-d", e.g. 2.14.1b-91-ge330-d).
# It is removed by default (empty), giving e.g. 2.14.1b-91-ge330. To add one, use --build-arg version_suffix=-xl
# (or edit the default here). Keep to letters, digits and "-":
# the version is also sent to hubs in the client tag, where characters like , < > $ | or spaces cause trouble.
ARG version_suffix=""
RUN grep -q -- '--dirty=-d' airdcpp-core/scripts/generate_version.py \
    && sed -i "s/--dirty=-d/--dirty=${version_suffix}/" airdcpp-core/scripts/generate_version.py

# This repository has its own web UI (stage 1), so skip the download of the standard one
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DINSTALL_WEB_UI=OFF -DCMAKE_INSTALL_PREFIX=/usr/local \
    && cmake --build build -j"$(nproc)" \
    && DESTDIR=/daemon-install cmake --install build --strip

# Which installed packages provide the shared libraries the daemon needs at runtime (installed in stage 3)
COPY list-runtime-deps.sh /tmp/list-runtime-deps.sh
RUN sh /tmp/list-runtime-deps.sh /daemon-install > /runtime-deps.txt \
    && cat /runtime-deps.txt

# --- Stage 3: the regular image ---
FROM debian:${distro}

# Runtime library packages, worked out in stage 2
COPY --from=daemon-build /runtime-deps.txt /tmp/runtime-deps.txt

RUN runtimeDeps=' \
        ca-certificates \
        locales \
        openssl \
        passwd \
        util-linux \
    ' \
# Install dependencies
    && export DEBIAN_FRONTEND=noninteractive \
    && apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends ${runtimeDeps} $(cat /tmp/runtime-deps.txt) \
# Cleanup
    && rm -f /tmp/runtime-deps.txt \
    && rm -rf /var/lib/apt/lists/*

# Node.js for the extensions of the client, taken from the same official Node.js 24 image that builds the web UI
# (stage 1), instead of a package repository set up with a downloaded script
COPY --from=webui-build /usr/local/bin/node /usr/local/bin/node
COPY --from=webui-build /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && node --version && npm --version

# Configure locale
ENV LANG=en_US.UTF-8
ENV LANGUAGE=en_US:en
ENV LC_ALL=en_US.UTF-8
RUN echo 'en_US.UTF-8 UTF-8' >> /etc/locale.gen \
    && locale-gen \
    && locale -a | grep -qix 'en_US.utf8'

# The daemon built in stage 2, laid out like the official portable package:
#   /airdcpp-webclient/airdcppd, dcppboot.xml (portable mode, config in ./config) and web-resources/
# The shared libraries (airdcpp, airdcpp-webapi) are in /usr/local/lib, which the binary has as its runpath.
COPY --from=daemon-build /daemon-install/usr/local/lib/ /usr/local/lib/
COPY --from=daemon-build /daemon-install/usr/local/bin/airdcppd /airdcpp-webclient/airdcppd
COPY --from=daemon-build /daemon/buildroot/resources/dcppboot.xml /airdcpp-webclient/dcppboot.xml
RUN ldconfig

# The web UI
COPY --from=webui-build /webui-classic/dist/ /airdcpp-webclient/web-resources/

# Create default directories
RUN mkdir -p /.airdcpp /Downloads /Share \
    # Set permission on default directories
    && chmod a+rwX /.airdcpp /Downloads /Share \
    # Create symlink to configuration directory
    && ln -sf /.airdcpp /airdcpp-webclient/config

# The single sign-on helper (OpenID Connect), started by entrypoint.sh when AUTH_MODE is sso or all
COPY sso/sso.mjs /sso/sso.mjs

COPY .airdcpp/ /.default-config

# Health check: asks the daemon's web server for the sign-in options (needs no account). Docker then shows the
# container as unhealthy when the daemon stops answering; it doesn't restart it by itself.
COPY healthcheck/healthcheck.mjs /healthcheck.mjs
HEALTHCHECK --interval=60s --timeout=15s --start-period=120s --retries=3 CMD ["node", "/healthcheck.mjs"]
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 5600 5601 21248 21249
ENTRYPOINT ["/entrypoint.sh"]
