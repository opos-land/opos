#!/bin/sh
# Starts Caddy for one built application. With BASIC_AUTH_PASSWORD set, as on Dev, every path but
# /healthz asks for BASIC_AUTH_USER and that password: the password is hashed here, so the hash
# never has to be kept anywhere, and it leaves the environment before Caddy starts
# (docs/adr/0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md).
set -eu

BASIC_AUTH=off
if [ -n "${BASIC_AUTH_PASSWORD:-}" ]; then
  BASIC_AUTH=on
  BASIC_AUTH_USER=${BASIC_AUTH_USER:-opos}
  BASIC_AUTH_HASH=$(printf '%s\n' "$BASIC_AUTH_PASSWORD" | caddy hash-password)
  export BASIC_AUTH_USER BASIC_AUTH_HASH
fi
unset BASIC_AUTH_PASSWORD
export BASIC_AUTH

# The commit Coolify deployed, which it writes into the .env file of each service, for the
# X-Opos-Commit header; Caddy puts it into the Caddyfile as text, so it is a commit's name or nothing
SOURCE_COMMIT=${SOURCE_COMMIT:-unknown}
case "$SOURCE_COMMIT" in
  *[!A-Za-z0-9._-]*)
    echo "SOURCE_COMMIT is no commit: $SOURCE_COMMIT" >&2
    exit 1
    ;;
esac
export SOURCE_COMMIT

# The server that answers the portal's routes with their head filled in, as its host and port
# inside the deployment's network (HEAD_UPSTREAM); an application without one, the panel and the
# admin application among them, starts every route from its plain document. Caddy puts the value
# into the Caddyfile as text, so it is a host and a port or nothing
PAGES=static
HEAD_UPSTREAM=${HEAD_UPSTREAM:-}
case "$HEAD_UPSTREAM" in
  '') ;;
  *[!A-Za-z0-9.:-]* | *:*:* | :* | *:)
    echo "HEAD_UPSTREAM is no host and port: $HEAD_UPSTREAM" >&2
    exit 1
    ;;
  *:*) PAGES=head ;;
  *)
    echo "HEAD_UPSTREAM is no host and port: $HEAD_UPSTREAM" >&2
    exit 1
    ;;
esac
export PAGES HEAD_UPSTREAM

# The origin of the tiles of the maps of the portal and the panel, which their pages may call
# besides the API, with a space before it as the Caddyfile's Content-Security-Policy takes it; the
# admin application calls none
# (docs/adr/0126-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md)
MAP_ORIGIN=
if [ "${APP:-}" = portal ] || [ "${APP:-}" = panel ]; then
  MAP_ORIGIN=' https://tiles.openfreemap.org'
fi
export MAP_ORIGIN

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
