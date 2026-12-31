# AirDC++ Web Client WebUI-Classic

Prebuilt image can be found at https://hub.docker.com/r/rafsis/airdcpp-web-client-webui-classic

A Debian based Docker image of AirDC++ Web Client with:

1. **AirDC++ Classic**, a web UI that looks and works like a desktop client – `webui-classic/`.
   It is the only web UI of the image; the standard web UI is not included.
2. **Hub user commands** in the hub and user-list menus (what the Windows client shows when you
   right-click a hub or a user) – `daemon-hubcommands.patch`
3. **System uptime** on the Home page of the web UI – `daemon-system-uptime.patch`
4. **Syncing between devices** of the Home widgets, notes, colors, emoji, shortcuts, startup choices and TV schedule
   settings of the web UI –
   `daemon-user-data.patch`
5. **Emoticon packs** for the chats of the web UI, read from the configuration directory –
   `daemon-emoticon-packs.patch`
6. **A fix for transfers that stay forever** after a failed connection, for example to a bot –
   `daemon-failed-connections.patch`
7. **ADL Search** as in the Windows client, with **Match ADL** in file lists, and a fix for a crash when file lists
   are read while they change – `daemon-adl-search.patch`
8. **A fix for a crash** when the client reconnects to a hub, and for web requests that read a hub's connection while
   it closes – `daemon-hub-reconnect.patch`
9. **Favorite users** as in the Windows client – `daemon-favorite-users.patch`
10. **A fix for private chats**: with an encrypted connection, your own messages that contain the other user's nick
    were treated as mentions of you (tinted and highlighted) – `daemon-pm-mention.patch`
11. **Single sign-on** (OpenID Connect, for example Authentik) next to or instead of passwords, chosen with the
    `AUTH_MODE` setting – `daemon-sso.patch` and the helper in `sso/`
12. **A fix for extension downloads**: a wrong buffer size when the checksum of a downloaded extension is checked –
    `daemon-extension-sha1.patch`

## The web UI

- A classic desktop layout with a menu bar, toolbar, window tabs at the bottom, sortable lists and right-click
  menus. Dark theme, with a layout of its own for phones.
- Hubs, private messages, search, file lists, download queue, transfers, favorite hubs, favorite users, system log,
  and viewing text, NFO, image, audio and video files, with working links in text and NFO files.
- **Emoji** in chats: text smileys shown as emoji or as the pictures of an emoticon pack, and a button for
  inserting them. It can be turned off.
- A **Home** window with system information (including IP addresses, disk space and hashing), RSS feeds, notes,
  recent private chats and recent searches. It can be turned off.
- **Keyboard shortcuts**, and switching tabs with the thumb buttons of the mouse. They can be changed and turned off.
- Tabs can be rearranged by dragging them with a mouse or pen. Closing a window returns to the previous one.
- Double-clicking a user in a user list opens the file list; double-clicking a bot opens a private chat.
- File lists have a filter like the one of the Windows client.
- **ADL Search**: searches that are matched against file lists, with the results in folders at the top of the list.
- Downloads with a priority of your choice, and downloads of the whole folder that a search result is in.
- **Favorite users**: a list with their descriptions, automatic slot granting and speed limit override.
- **Search Spy**: the searches that other users make, as they arrive.
- **TV schedule**: the TV episodes of today, this week, this month and next month from
  [TVmaze](https://www.tvmaze.com), in your local time or a time zone of your choice, with filters and a hub search
  for an episode (with `1080p` or another text added). Shows can be added to **My shows**, which are marked in the
  list. It can be disabled in the settings. The browser contacts TVmaze while this window is shown or when you search
  for a show.
- Your own colors and color sets, tab highlights per event, text sizes, chat font and timestamps.
- The toolbar refreshes the whole share, the incoming folders or a single shared folder.
- Typing `@` in a chat suggests nicks to complete.
- Chat commands are passed to the client, so extensions that add `/commands` can react to them.
- The settings of the official web UI, with a search box. Changes take effect when you save them.

Details are in [webui-classic/README.md](webui-classic/README.md).

## Build

You need Docker and an internet connection: the build fetches base images, Debian packages, the daemon source,
the npm packages of the web UI and Node.js (for extensions).

```sh
./build.sh
```

The script only **builds** an image in your local Docker. It does not upload it anywhere. The image is named
`airdcpp-web-client-webui-classic` and tagged with the date and time of the build, for example
`airdcpp-web-client-webui-classic:20260131-1845`. The script prints the name when it is done; no `latest` tag
is set.

The build runs with `--no-cache` and `--pull`: every step is done again, including compiling the daemon, and the
Debian and Node.js base images are fetched again, so that their security updates are included. Each build takes about
as long as the first one.

`IMAGE` and `TAG` can be set as environment variables to use another name or tag, for example
`TAG=test ./build.sh`.

## Run

An example `docker-compose.yml`. Replace `DATE-TIME` with the tag of the image that you built
(`docker images airdcpp-web-client-webui-classic` lists them):

```yaml
services:
  airdcpp:
    image: airdcpp-web-client-webui-classic:DATE-TIME
    environment:
      PUID: "1000"
      PGID: "1000"
    ports:
      - "5600:5600"        # web UI, HTTP
      - "5601:5601"        # web UI, HTTPS (self-signed certificate)
      - "21248:21248/tcp"  # incoming connections
      - "21248:21248/udp"  # incoming search results
      - "21249:21249/tcp"  # encrypted incoming connections
    volumes:
      - ./config:/.airdcpp
      - ./downloads:/Downloads
      - ./share:/Share
    restart: unless-stopped
```

```sh
mkdir -p config downloads share    # they must be writable for PUID and PGID
docker compose up -d
```

| Variable        | Meaning                                                                                   |
|-----------------|-------------------------------------------------------------------------------------------|
| `PUID`, `PGID`  | user and group that the client runs as, 101 or higher; required when started as root      |
| `UMASK`         | optional, for example `022`                                                               |
| `LOG_STARTUP`   | optional; any value prints what the start script does                                     |

The web UI is at `http://host:5600/`.

### Health check

The image has a Docker health check (`healthcheck/healthcheck.mjs`). Once a minute it asks the web server for the
sign-in options, which needs no account, at the port and address set in the web server settings (HTTP, or HTTPS when
the HTTP port is turned off). After three failed checks in a row (the first two minutes after a start don't count),
Docker shows the container as **unhealthy**, as does Unraid. Docker doesn't restart an unhealthy container by
itself; a tool such as *autoheal* can do that.

### Login

With an empty configuration directory the container copies the defaults from `.airdcpp/`, which contain one web
user, `admin`, with administrator permissions. The file only holds a hash of its password. To set your own
password, run the commands below. When asked, enter `admin`, answer `y` and type the new password twice.

```sh
docker compose stop airdcpp
docker compose run --rm airdcpp --add-user
docker compose up -d
```

### Single sign-on (OpenID Connect)

By default only user name and password work (`AUTH_MODE=simple`). Set `AUTH_MODE` to choose:

| `AUTH_MODE`        | Sign-in                                                                              |
|--------------------|--------------------------------------------------------------------------------------|
| `simple` (default) | user name and password only                                                          |
| `sso`              | single sign-on only. The daemon refuses passwords, for the web UI and for API clients |
| `all`              | both; the login page shows the form and a **Sign in with SSO** button                |

It is an environment variable and not a setting in the web UI, because it has to be known before anyone has signed
in, and so that a wrong value in a setting can't lock you out: change the variable and restart the container.

The container then also runs a small helper (`sso/sso.mjs`, no extra packages). It does the OpenID Connect login
(authorization code flow with PKCE), and sends the browser back to the web UI with a token that is valid for one
minute and can be used once. The token is signed with a key that is made on every start and only the helper and the
daemon have. The daemon turns it into a normal session.

1. In the identity provider, make an **OAuth2/OpenID provider** and an application for it. In Authentik: a provider
   of the type *OAuth2/OpenID Provider*, client type *Confidential* (or *Public*), and the **redirect URI**
   `<SSO_PUBLIC_URL>/callback`. Scopes: `openid`, `profile` and `email`. The issuer URL is then
   `https://auth.example.com/application/o/<application slug>/` (it is shown on the provider page).
2. Nothing else needs forwarding or publishing: the daemon passes the requests for `/sso` on to the helper, which
   only listens inside the container. `SSO_PUBLIC_URL` is the address of the web UI followed by `/sso`, so the
   reverse proxy that already serves the web UI is enough.
3. Make sure that every person who may sign in has a **web user** in the client with the same name, or choose one
   web user for everyone with `SSO_DAEMON_USER`. The web users (and their permissions) are still those of the client.

```yaml
services:
  airdcpp:
    image: airdcpp-web-client-webui-classic:DATE-TIME
    environment:
      PUID: "1000"
      PGID: "1000"
      AUTH_MODE: all                      # simple, sso or all
      SSO_ISSUER: https://auth.example.com/application/o/airdcpp/
      SSO_CLIENT_ID: the-client-id
      SSO_CLIENT_SECRET: the-client-secret   # leave out for a public client
      SSO_PUBLIC_URL: https://dc.example.com/sso
    ports:
      - "5600:5600"
      # ...
```

| Variable             | Meaning                                                                                      |
|----------------------|----------------------------------------------------------------------------------------------|
| `AUTH_MODE`          | `simple` (default), `sso` or `all`                                                           |
| `SSO_ISSUER`         | issuer URL of the provider (required for `sso` and `all`)                                    |
| `SSO_CLIENT_ID`      | client ID (required)                                                                         |
| `SSO_CLIENT_SECRET`  | client secret; empty for a public client (PKCE is always used)                               |
| `SSO_PUBLIC_URL`     | the address of the web UI as the browser reaches it, followed by `/sso` (required), for example `https://dc.example.com/sso`; the redirect URI is this + `/callback` |
| `SSO_PORT`           | port of the helper inside the container (localhost only), default `5602`; nothing to publish |
| `SSO_ALLOWED_ORIGINS`| addresses of the web UI that the helper may return to, comma separated. Default: the address of `SSO_PUBLIC_URL`, which is right in all normal cases |
| `AUTH_PASSWORD_USERS`| in `sso` mode: web users (comma separated) that may still sign in with a password, for API clients that can't use single sign-on, such as a dashboard. The login page still only shows the SSO button |
| `SSO_SCOPES`         | default `openid profile email`                                                               |
| `SSO_USER_CLAIM`     | claim with the web user name, default `preferred_username`                                   |
| `SSO_DAEMON_USER`    | sign everyone in as this web user instead                                                    |
| `SSO_ALLOWED_GROUPS` | only members of these groups (comma separated) may sign in; the provider's own access rules (in Authentik, the application's policy bindings) apply as well |
| `SSO_GROUPS_CLAIM`   | claim with the groups, default `groups`                                                      |

Things to know:

- The container stops with a message if `AUTH_MODE` is `sso` or `all` and a required setting is missing.
- In `sso` mode, passwords stop working everywhere (the web UI and API clients). If the identity provider is
  down, set `AUTH_MODE=all` (or remove it) and restart the container to use a password again.
- **API clients** (a dashboard such as Homepage, scripts) sign in with a user name and password. In `sso` mode, make
  a web user only for that with the permissions it needs and no more, and list it in `AUTH_PASSWORD_USERS`. Only
  that user can still use a password; everyone else has to use single sign-on. A long random password is a good
  idea, since it is the one way in that isn't protected by the identity provider. (`AUTH_MODE=all` also works, but
  lets every web user use a password.)
- **Log out** ends the session in the client only. The identity provider keeps its own session, so **Sign in with
  SSO** usually signs you straight back in; end that session in the provider to really sign out.
- *Keep me logged in* works as with a password: the client keeps a refresh token in the browser.
- The helper reads the user from the ID token that it gets directly from the provider's token endpoint over TLS (as
  OpenID Connect allows). Use an `https://` issuer.
- Every sign-in, and every refusal, is written to the container log (`[sso] ...`); failed token attempts are limited
  per address like failed passwords.

### Updating

Build a new image with `./build.sh`, put its tag in the `image:` line of `docker-compose.yml`, then:

```sh
docker compose up -d
```

Settings, web users and the synced data of the web UI are kept in the configuration directory.

## What is different from the plain build

Hub user commands, system uptime, syncing, emoticon packs, the transfer fix, ADL Search, the reconnect fix and
favorite users are **daemon** changes (C++). For the commands, the web UI asks the daemon for the `hub` and `hub_user`
menus, so they show up in its menus.
These changes mean the image **cannot use the official release tarball**: the Dockerfile builds the daemon from
source with the patches applied, and assembles the same layout as the official portable package
(`airdcppd`, `dcppboot.xml`, `web-resources/`).

| What         | Pinned to                                                                      |
|--------------|--------------------------------------------------------------------------------|
| Debian       | `distro` = `trixie-slim` (Debian 13), for building the daemon and for running  |
| Web UI build | `node:24-trixie-slim` (Debian 13), only used while building                    |
| Daemon       | `daemon_ref` = `e330cf88…` (version string `2.14.1b-91`)                       |

The packages with the libraries that the daemon needs at runtime are not listed in the Dockerfile:
`list-runtime-deps.sh` looks them up after the build.

By default the git "modified working tree" suffix (`-d`) is left out of the version string. To add a suffix of
your own, use `docker build --build-arg version_suffix=-xl …`.

## System uptime

A web page can't ask the server for its uptime, and the daemon API only reports when the client was started.
`daemon-system-uptime.patch` adds `system_started` to the system information: the current time minus the first
number of `/proc/uptime`. Only logged-in users receive it. Inside a Docker container this is normally the uptime of
the **host machine**, as containers share its kernel. Without the patch the Home page leaves the line out.

## Syncing between devices

The daemon API has nowhere to keep data of a web UI, so `daemon-user-data.patch` adds it:

| Request                                | Does                                                                   |
|----------------------------------------|------------------------------------------------------------------------|
| `GET /api/v1/system/user_data/<key>`   | returns `{"revision", "value"}` (revision 0 = nothing stored)          |
| `POST /api/v1/system/user_data/<key>`  | stores `{"value", "revision"}`; `409` if the revision is out of date   |
| `DELETE /api/v1/system/user_data/<key>`| removes the value                                                      |
| `system` event `user_data_updated`     | tells the other sessions of the same user what changed                 |

- Every web user can only reach their own data. The data of a removed web user is deleted.
- It is saved in `WebUserData.json` in the configuration directory (`/.airdcpp`), so it survives container updates
  as long as that directory is kept. Include it in your backups. It is **not encrypted**.
- Limits: keys of letters, digits and `_` (at most 64), 256 KiB and 32 levels per value, 200 keys per user.

## Emoticon packs

The web UI shows text smileys with the emoji of the device. To use pictures instead, put emoticon packs into the
folder `EmoPacks` of the configuration directory: `./config/EmoPacks` with the example `docker-compose.yml`
(`/.airdcpp/EmoPacks` in the container, which creates the folder when it starts). A pack is laid out like those of
the Windows client:

```
config/EmoPacks/
  Name.xml        <- lists the text codes and their pictures
  Name/           <- the pictures that the file lists
    ...
```

No pack comes with the image. The contents of the `EmoPacks` folder of a Windows installation can be copied as they
are. Then choose the pack under **Settings → View → Emoji** (press **Reload** if the page was open) and save.

- The files must be readable and writable for the user that the client runs as. A container that is started as root
  takes care of that when it starts; one started with `--user` refuses to start if a file in the configuration
  directory isn't.
- `daemon-emoticon-packs.patch` makes the web server answer `/emopacks` (the names of the packs) and
  `/emopacks/<path>` (`.xml`, `.bmp`, `.gif`, `.png`, `.jpg`, `.jpeg` and `.webp` files of that folder), only to
  logged-in users. As on Windows, the case of file names doesn't matter.

## Failed transfers

When a user doesn't support a way of connecting that the client asks for, as many bots don't, the transfer fails with
a message such as *The remote user doesn't support … protocol*. The client doesn't try such a connection again by
itself, and without the patch it also never removes the line from the transfer list: removing the files from the
queue or choosing **Disconnect** changes nothing, and the line stays until the user goes offline.

With `daemon-failed-connections.patch` the line goes away as soon as nothing is waiting to be downloaded from the
user: after **Remove file from queue** or **Remove user from queue** in its menu, or after closing the file list.
While something is still queued the line stays and shows the error, and **Force connection attempt** tries again.
Without the patch, **Force connection attempt** after emptying the queue removes such a line too.

## ADL Search

The official daemon has the matching engine of ADL Search, but leaves it out of the web client and has no way to
reach it. `daemon-adl-search.patch` switches it on and adds it to the API. The searches are kept in `ADLSearch.xml`
in the configuration directory, in the format of the Windows client, so its file can be copied there while the
container is stopped (or copied while it runs, followed by **Reload** in the ADL Search window).

| Request                                     | Does                                                                      |
|---------------------------------------------|---------------------------------------------------------------------------|
| `GET /api/v1/adl/searches`                  | returns `{"revision", "searches", "settings"}`                             |
| `POST /api/v1/adl/searches`                 | replaces them: `{"revision", "searches"}`; `409` if the revision is out of date |
| `POST /api/v1/adl/reload`                   | reads `ADLSearch.xml` again                                               |
| `POST /api/v1/adl/settings`                 | `{"match_full_lists", "break_on_first"}`                                   |
| `POST /api/v1/adl/test`                     | tries a search string: `{"pattern", "regex", "text"}`                      |
| `POST /api/v1/filelists/<id>/adl_match`     | matches an open list; a partial list of another user is downloaded in full  |
| `POST /api/v1/filelists/<id>/full_list`     | downloads the full list of a user whose list is open in part                |
| `POST /api/v1/filelists` with `"full": true`| opens the full list right away                                             |

Viewing the searches needs the permission to view settings, changing them the permission to edit settings, and
matching a list the permission to download.

A file list has an `adl_status` field, also sent in `filelist_updated`, which the web UI shows as a status line. It is
`null` unless the list is being matched or has been:
`{"id": "waiting" | "reading" | "matching" | "matched" | "failed", "run", "files", "directories", "error"}`. `files`
and `directories` count the items directly in the result folders, and `run` counts the runs that have ended. A list
that is matched as it is opened has no status while no search is switched on.

The patch also fixes a crash that the official daemon has: a web request for the content of a file list could read
it while the thread of the list was replacing it. Matching makes that happen much more easily. Such requests are now
answered by the thread of the list, which means that they wait while the list is being loaded again.

## Hub reconnects

Before the official daemon connects to a hub again, it discards the old connection, whose own thread then deletes it.
The daemon could still read the connection after that, which could crash it; in tests that kept reconnecting to many
hubs this happened within seconds. `daemon-hub-reconnect.patch` changes four things:

- Whether the connection's thread or the caller deletes it is decided before the thread can act.
- The pointer to a discarded hub connection is cleared before the connection is deleted.
- Web requests that ask whether a hub's certificate matched its keyprint get a stored result instead of reading
  the connection.
- The same for the encryption of the connection (protocol and cipher, whether the certificate is trusted, the
  keyprint): it is stored when the connection is ready and cleared when it is let go. Before, every web request that
  listed the hubs read these from the connection after only checking that the hub was connected, so a hub that was
  closed or reconnected in between could be read while its connection was being deleted.

What the web API reports is unchanged. A stress test ran ten minutes against a build with AddressSanitizer: four
encrypted hubs were opened and closed about 2 300 to 2 900 times and reconnected about 1 000 times, while six threads
kept listing the hubs (about 450 000 to 490 000 requests). The client didn't crash and nothing was reported, either
before the last change or after it. So the last change closes a gap that the code had, rather than one that the test
could hit.

## Favorite users

The client has favorite users, but the web API of the official daemon can't list or change them.
`daemon-favorite-users.patch` adds that:

| Request                                  | Does                                                                          |
|------------------------------------------|-------------------------------------------------------------------------------|
| `GET /api/v1/users/favorites`            | returns the favorite users                                                    |
| `POST /api/v1/users/favorites/<cid>`     | adds a user (`{"hub_url"}`); a user that is a favorite already isn't changed  |
| `PATCH /api/v1/users/favorites/<cid>`    | changes `description`, `auto_grant` and `override_limiter`                    |
| `DELETE /api/v1/users/favorites/<cid>`   | removes the user from the favorite users                                      |
| `users` events                           | `favorite_user_added`, `favorite_user_updated`, `favorite_user_removed`       |

Listing the users and receiving the events needs the permission to view settings, changing them the permission to edit
settings. The client keeps them in `Favorites.xml` in the configuration directory, as before, so favorite users that
are already in that file are listed too.

## How the hub commands behave

- Commands come from hubs (sent by the hub) and from the user's own saved commands, filtered for the hub
  exactly like the Windows client does (all hubs / a specific hub / `op` hubs, NMDC vs ADC).
- They appear in the hub menu (hub-context commands) and in the user menu in the user list (user-context
  commands). Names containing `/` become submenus.
- `%[line:Label]` and `%[kickline:Label]` prompts become input fields in a dialog. A prompt used more than
  once in a command asks only once. Fields may be left empty.
- Clicking sends the command through the daemon's own user command code (`sendUserCmd`), the same path
  the Windows client uses. The command id sent by the browser is re-checked against the commands that are
  actually available for that hub, so a forged id for another hub's command is ignored.

### Not included

- Search-result and filelist context commands (only the hub and user-list contexts are wired).
- Separators are skipped (the menu API has no separator item).

## Files

| File                              | Purpose                                                                 |
|-----------------------------------|-------------------------------------------------------------------------|
| `Dockerfile`                      | web UI build → daemon build → runtime image                             |
| `webui-classic/`                  | source of the web UI                                                    |
| `daemon-hubcommands.patch`        | daemon change: hub user commands (new `HubCommandMenuProvider`)         |
| `daemon-system-uptime.patch`      | daemon change: `system_started` in the system information               |
| `daemon-user-data.patch`          | daemon change: small per-user data store for the web UI                 |
| `daemon-emoticon-packs.patch`     | daemon change: serves the emoticon packs of the configuration directory |
| `daemon-failed-connections.patch` | daemon fix: failed transfers with nothing left to download are removed  |
| `daemon-adl-search.patch`         | daemon change: ADL Search; fix for a crash when reading file lists      |
| `daemon-hub-reconnect.patch`      | daemon fix: crash when reconnecting to a hub                            |
| `daemon-favorite-users.patch`     | daemon change: lists and changes favorite users                         |
| `daemon-pm-mention.patch`         | daemon fix: own messages in an encrypted private chat aren't mentions   |
| `daemon-sso.patch`                | daemon change: single sign-on sessions, `AUTH_MODE`, sign-in discovery  |
| `sso/sso.mjs`, `sso/sso.test.mjs` | the OpenID Connect helper of the container, and its tests               |
| `list-runtime-deps.sh`            | finds the runtime library packages during the build                     |
| `entrypoint.sh`, `.airdcpp/`      | container entrypoint and default config                                 |
| `healthcheck/`                    | the health check of the container, and its tests                        |
| `build.sh`                        | builds the image, without cache and with fresh base images; uploads nothing |
| `.github/workflows/`              | tests and browser tests on every push; the image is built and pushed by hand, after both |
| `daemon-extension-sha1.patch`     | daemon fix: buffer size of the checksum of downloaded extensions       |

### The extension checksum fix

The daemon writes the checksum of a downloaded extension with a wrong buffer size. Builds with a compiler
that checks buffer sizes (such as Ubuntu's) abort the daemon when an extension with a checksum is downloaded, and
with others it is undefined behaviour. `daemon-extension-sha1.patch` corrects the size; the Dockerfile applies it
after the other patches.
