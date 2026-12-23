#!/usr/bin/env bash
# Builds the images as a deployment's server does and tries what a build alone does not show: that
# the API's bundle finds every import in its production dependencies, that an application answers
# a route with its page and its headers, that the portal's pages come with their head from the
# server beside it, and without it when that server is gone, and that the error tracker of
# infra/k8s sets itself up, takes an error, the frontends' source maps and a read as the cluster's
# do. Needs Docker and nothing else; run it after a change to the Dockerfile, the Caddyfile, the
# dependencies, the workspace's packages or the error tracker's image or scripts.
#
#   infra/docker/check.sh
set -euo pipefail

cd "$(dirname "$0")/../.."
# An address no deployment has: a bundle that names it was built here, from this tree
api_url=https://opos-control.invalid
name=opos-images-check-portal
guarded=opos-images-check-guarded
# The portal beside the server that answers its pages, on a network of their own
network=opos-images-check
head=opos-images-check-head
served=opos-images-check-served
password=opos-check-password
commit=0123456789abcdef0123456789abcdef01234567
# The error tracker, on a network of its own with the upload of the source maps
errors=opos-images-check-errors
errors_network=opos-images-check-errors
errors_data=opos-images-check-errors-data
errors_maps=opos-images-check-errors-maps

build() {
  docker build --quiet -f infra/docker/Dockerfile "$@" . >/dev/null
}

echo "Building the api, the tools, the backup, the panel, the portal with the server beside it, the admin application and the upload of their source maps"
build --target api -t opos-api:check
build --target tools -t opos-tools:check
build --target backup -t opos-backup:check
# The arguments of a release's builds, as its workflows give them
for app in panel portal admin; do
  build --target web --build-arg APP="$app" --build-arg VITE_API_URL="$api_url" \
    --build-arg VITE_PORTAL_URL=https://opos-control.invalid \
    --build-arg VITE_PANEL_URL=https://opos-control.invalid \
    --build-arg VITE_COMMIT="$commit" -t "opos-$app:check"
done
# The server beside the portal is cut from the portal's image, as a release cuts it. Without that
# image it is no image at all, not even with the arguments a build of the portal takes
build --target head --build-context portal-image=docker-image://opos-portal:check \
  -t opos-portal-head:check
if build --target head --build-arg APP=portal --build-arg VITE_API_URL="$api_url" \
  --build-arg VITE_PANEL_URL=https://opos-control.invalid 2>/dev/null; then
  echo "The server beside the portal was built without the portal's image" >&2
  exit 1
fi
build --target sourcemaps -t opos-sourcemaps:check

# Without its environment the API stops at the validation, past every import of the bundle
echo "Starting the api without its environment"
log=$(docker run --rm opos-api:check 2>&1 || true)
if ! grep -q 'Invalid environment' <<<"$log"; then
  echo "$log" >&2
  echo "The api did not reach the validation of its environment" >&2
  exit 1
fi

# A build whose install layer came from the cache leaves the manifests newer than the install; a
# step of the tools still runs, past pnpm's check of the dependencies, to the validation of its
# environment
echo "Running a step of the tools with the manifests newer than the install"
log=$(docker run --rm -u 0 opos-tools:check sh -c \
  'touch /repo/package.json /repo/packages/db/package.json &&
   su node -s /bin/sh -c "cd /repo/packages/db && pnpm run db:roles"' 2>&1 || true)
if ! grep -q 'OPOS_APP_PASSWORD is not set' <<<"$log"; then
  echo "$log" >&2
  echo "A step of the tools did not reach the validation of its environment" >&2
  exit 1
fi

# The backup holds the tools it drives, at the server's major version, and refuses to start
# without its connection
echo "Running the backup without its environment"
log=$(docker run --rm opos-backup:check sh -c \
  'pg_dump --version && age --version && curl --version && rclone version && backup' 2>&1 || true)
for expected in 'pg_dump (PostgreSQL) 17\.' '^v1\.' '^curl 8\.' '^rclone v1\.' 'backup needs PGHOST'; do
  if ! grep -q "$expected" <<<"$log"; then
    echo "$log" >&2
    echo "The backup image did not show $expected" >&2
    exit 1
  fi
done

# The address Docker published a container's port at. Docker picks the host port, and picks again
# when the bind fails: a fixed one may be held in TIME_WAIT by a connection this check closed
address() {
  docker port "$1" 8080/tcp | head -n 1
}

echo "Asking the portal for a route"
docker run --rm -d --name "$name" -p 127.0.0.1::8080 opos-portal:check >/dev/null
docker run --rm -d --name "$guarded" -p 127.0.0.1::8080 \
  -e BASIC_AUTH_PASSWORD="$password" -e SOURCE_COMMIT="$commit" opos-admin:check >/dev/null
cleanup() {
  docker stop "$name" "$guarded" "$served" "$head" "$errors" >/dev/null 2>&1 || true
  docker network rm "$network" "$errors_network" >/dev/null 2>&1 || true
  docker volume rm "$errors_data" "$errors_maps" >/dev/null 2>&1 || true
}
trap cleanup EXIT
portal_at=$(address "$name")
guarded_at=$(address "$guarded")
for at in "$portal_at" "$guarded_at"; do
  for _ in $(seq 30); do
    curl -fsS -o /dev/null "http://$at/healthz" 2>/dev/null && break
    sleep 1
  done
done

# A route of the application, not a file: the fallback to index.html and the headers at once
headers=$(curl -fsS -D - -o /dev/null "http://$portal_at/any/edition")
expect() {
  if ! grep -qi "$1" <<<"$headers"; then
    echo "$headers" >&2
    echo "The answer lacks: $1" >&2
    exit 1
  fi
}
expect "content-type: text/html"
# The portal may call the tiles of its map, as the panel may and the admin application may not
expect "content-security-policy: .*connect-src 'self' $api_url https://tiles.openfreemap.org;"
# A file read with the session is shown from the page's own copy of it
expect "content-security-policy: .*img-src 'self' data: blob: $api_url;"
expect "strict-transport-security: max-age=63072000; includeSubDomains"
expect "x-frame-options: DENY"
expect "x-content-type-options: nosniff"
# The portal runs without a commit, as a build outside a deployment does
expect "x-opos-commit: unknown"

# A built file is kept for good, and the answer that one is missing never: a browser that asked
# while a release rolled out would otherwise go on without the file once it is there
headers=$(curl -sS -D - -o /dev/null "http://$portal_at/assets/missing.js")
expect "^HTTP/[0-9.]* 404"
expect "cache-control: no-store"

# The bundle carries the debug ID the error tracker matches its map by; the map is not served, and
# waits outside what Caddy serves for the sourcemaps Job, with the same ID
script=$(curl -fsS "http://$portal_at/" | grep -o '/assets/index-[A-Za-z0-9_-]*\.js' | head -n 1)
headers=$(curl -fsS -D - -o /dev/null "http://$portal_at$script")
expect "cache-control: public, max-age=31536000, immutable"
debug_id=$(curl -fsS "http://$portal_at$script" | grep -o 'debugId=[0-9a-f-]*' | head -n 1 | cut -d= -f2)
if [ -z "$debug_id" ]; then
  echo "The portal's bundle $script carries no debug ID" >&2
  exit 1
fi
status=$(curl -s -o /dev/null -w '%{http_code}' "http://$portal_at$script.map")
if [ "$status" != 404 ]; then
  echo "The source map of $script answered $status, not 404" >&2
  exit 1
fi
if ! docker run --rm opos-portal:check sh -c "grep -q '\"debug_id\":\"$debug_id\"' /maps$script.map"; then
  echo "The portal's image holds no map of $script with its debug ID under /maps" >&2
  exit 1
fi
if docker run --rm opos-portal:check sh -c 'find /srv -name "*.map" | grep -q .'; then
  echo "The portal's image serves a source map from /srv" >&2
  exit 1
fi

# The upload holds Sentry's command-line tool at the lockfile's version, and refuses to start
# without the error tracker
echo "Running the upload of the source maps without its environment"
expected=$(sed -n 's/^ *"sentry": "\([0-9.]*\)",*$/\1/p' package.json)
log=$(docker run --rm opos-sourcemaps:check sh -c 'node /opt/sentry/dist/bin.cjs --version; sourcemaps' 2>&1 || true)
for line in "^$expected\$" 'sourcemaps needs SENTRY_URL'; do
  if ! grep -q "$line" <<<"$log"; then
    echo "$log" >&2
    echo "The upload of the source maps did not show $line" >&2
    exit 1
  fi
done

# With a password, as on Dev, every path but the health check asks for it, and the hash Caddy
# checks against was made from it
answer() {
  curl -s -o /dev/null -w '%{http_code}' "$@"
}
for check in \
  "401 http://$guarded_at/" \
  "401 http://$guarded_at/assets/missing.js" \
  "200 http://$guarded_at/healthz" \
  "401 -u opos:wrong http://$guarded_at/" \
  "200 -u opos:$password http://$guarded_at/"; do
  expected=${check%% *}
  # shellcheck disable=SC2086
  actual=$(answer ${check#* })
  if [ "$actual" != "$expected" ]; then
    echo "The guarded admin application answered $actual, not $expected: ${check#* }" >&2
    exit 1
  fi
done
# The commit a deployment hands over. Caddy answers a request without basic auth with its 401
# alone, none of the Caddyfile's headers on it
headers=$(curl -fsS -D - -o /dev/null -u "opos:$password" "http://$guarded_at/")
expect "x-opos-commit: $commit"
expect "content-security-policy: .*connect-src 'self' $api_url;"

# A value that is no commit's name stops the application before Caddy reads it
if docker run --rm -e SOURCE_COMMIT='x" y' opos-portal:check >/dev/null 2>&1; then
  echo "The portal started with a commit that is no commit's name" >&2
  exit 1
fi

# Caddy's own environment, not the container's, which an exec inherits. Caddy holds a capability,
# which leaves its environment to a privileged root alone; the hash proves the read saw it.
if ! environ=$(docker exec --privileged -u 0 "$guarded" sh -c "tr '\\0' '\\n' </proc/1/environ") ||
  ! grep -q '^BASIC_AUTH_HASH=' <<<"$environ"; then
  echo "Caddy's environment could not be read" >&2
  exit 1
fi
if grep -q '^BASIC_AUTH_PASSWORD=' <<<"$environ"; then
  echo "The password stayed in Caddy's environment" >&2
  exit 1
fi

# The server beside the portal stops without its environment, past every import of its one file
echo "Starting the server beside the portal without its environment"
log=$(docker run --rm opos-portal-head:check 2>&1 || true)
if ! grep -q 'Invalid environment' <<<"$log"; then
  echo "$log" >&2
  echo "The server beside the portal did not reach the validation of its environment" >&2
  exit 1
fi

# The portal asks that server for its pages. The API's address is one nothing answers at, so the
# pages that would read it get the plain head; a page that reads nothing is named all the same
echo "Asking the portal for a page beside the server that answers its pages"
docker network create "$network" >/dev/null
docker run --rm -d --name "$head" --network "$network" \
  -e PORTAL_URL=https://opos-control.invalid -e API_URL="$api_url" opos-portal-head:check >/dev/null
docker run --rm -d --name "$served" --network "$network" -p 127.0.0.1::8080 \
  -e HEAD_UPSTREAM="$head:8081" opos-portal:check >/dev/null
served_at=$(address "$served")
page=""
for _ in $(seq 30); do
  page=$(curl -fsS "http://$served_at/privacy" 2>/dev/null || true)
  grep -q 'og:site_name' <<<"$page" && break
  sleep 1
done
holds() {
  if ! grep -q "$1" <<<"$page"; then
    echo "$page" >&2
    echo "The page lacks: $1" >&2
    exit 1
  fi
}
holds '<meta property="og:site_name" content="OPOS" data-server-head>'
holds '<link rel="canonical" href="https://opos-control.invalid/privacy" data-server-head>'
holds '<div id="root"></div>'
# The document is the server's and its bundles the portal image's: every script and stylesheet it
# names, the portal serves
assets=$(grep -oE '/assets/[A-Za-z0-9_.-]+\.(js|css)' <<<"$page" | sort -u || true)
if ! grep -q '\.js$' <<<"$assets" || ! grep -q '\.css$' <<<"$assets"; then
  echo "$page" >&2
  echo "The page the server beside the portal answers names no script or no stylesheet" >&2
  exit 1
fi
for asset in $assets; do
  if ! curl -fsS -o /dev/null "http://$served_at$asset"; then
    echo "The page the server beside the portal answers names $asset, which the portal does not serve" >&2
    exit 1
  fi
done
# The headers are the portal's own, on a page the other server answered
headers=$(curl -fsS -D - -o /dev/null "http://$served_at/privacy")
expect "content-type: text/html"
expect "content-security-policy: .*connect-src 'self' $api_url https://tiles.openfreemap.org;"
expect "cache-control: no-cache"
expect "x-opos-commit: unknown"

# A page that is not there is a 404 with the portal's document, which says so itself; a built file
# is still the portal's own to serve
status=$(curl -s -o /dev/null -w '%{http_code}' "http://$served_at/no/such/page")
if [ "$status" != 404 ]; then
  echo "A page that is not there answered $status, not 404" >&2
  exit 1
fi
page=$(curl -s "http://$served_at/no/such/page")
holds '<meta name="robots" content="noindex" data-server-head>'
holds '<div id="root"></div>'
headers=$(curl -sS -D - -o /dev/null "http://$served_at/assets/missing.js")
expect "^HTTP/[0-9.]* 404"
expect "cache-control: no-store"

# Where to report a vulnerability, a file of the build in plain text as RFC 9116 asks
headers=$(curl -fsS -D - -o /dev/null "http://$served_at/.well-known/security.txt")
expect "content-type: text/plain; charset=utf-8"
page=$(curl -fsS "http://$served_at/.well-known/security.txt")
holds 'Contact: mailto:security@opos.land'

# Without that server the portal opens all the same, from its plain document and under its headers
docker stop "$head" >/dev/null
headers=$(curl -fsS -D - -o /dev/null "http://$served_at/privacy")
expect "content-type: text/html"
expect "content-security-policy: .*connect-src 'self' $api_url https://tiles.openfreemap.org;"
expect "cache-control: no-cache"
page=$(curl -fsS "http://$served_at/privacy")
holds '<div id="root"></div>'
if grep -q 'data-server-head' <<<"$page"; then
  echo "The portal answered a filled head with the server beside it stopped" >&2
  exit 1
fi

# A value that is no host and port stops the portal before Caddy reads it
if docker run --rm -e HEAD_UPSTREAM='head 8081' opos-portal:check >/dev/null 2>&1; then
  echo "The portal started with a HEAD_UPSTREAM that is no host and port" >&2
  exit 1
fi

# --- the error tracker --------------------------------------------------------------------------

# The image the cluster runs, whose own start start.sh repeats with two web workers: a new version
# that starts otherwise fails here until start.sh follows it
tracker=$(sed -n 's/^ *image: \(bugsink\/bugsink:.*\)$/\1/p' infra/k8s/base/errors.yaml | head -n 1)
docker pull --quiet "$tracker" >/dev/null
started=$(docker image inspect "$tracker" --format '{{json .Config.Cmd}}')
# shellcheck disable=SC2016 # $PORT stays as the image writes it
expected='["monofy","bugsink-show-version","&&","bugsink-manage","check","--deploy","--fail-level","WARNING","&&","bugsink-manage","migrate","snappea","--database=snappea","&&","bugsink-manage","migrate","&&","bugsink-manage","prestart","&&","gunicorn","--config","gunicorn.docker.conf.py","--bind=0.0.0.0:$PORT","--access-logfile","-","bugsink.wsgi","|||","bugsink-runsnappea"]'
if [ "$started" != "$expected" ]; then
  echo "$started" >&2
  echo "The error tracker's image starts otherwise than infra/k8s/base/errors/start.sh does" >&2
  exit 1
fi

# Values of the shapes the errors secret renders: a UUID's hex, tokens of 40 hex digits
errors_key=$(printf 'c%.0s' $(seq 32))
upload_token=$(printf 'a%.0s' $(seq 40))
read_token=$(printf 'b%.0s' $(seq 40))
tracker_env=(
  -e SECRET_KEY=opos-check-secret-key-of-the-error-tracker-0123456789
  -e ERRORS_ADMIN_EMAIL=admin@opos-control.invalid
  -e ERRORS_ADMIN_PASSWORD="$password"
  -e ERRORS_KEY="$errors_key"
  -e ERRORS_UPLOAD_TOKEN="$upload_token"
  -e ERRORS_READ_TOKEN="$read_token"
  -e "ALLOWED_HOSTS=errors,localhost"
  -e UPLOAD_BASE_URL=http://errors:8000
  -e PHONEHOME=False
  -e USER_REGISTRATION=CB_NOBODY
  -e SNAPPEA_NUM_WORKERS=2
  -e MAX_EVENT_AGE_DAYS=14
  -e EMAIL_HOST=localhost
  -e EMAIL_PORT=1025
  -v "$errors_data:/data"
  -v "$PWD/infra/k8s/base/errors:/opos:ro"
)

# The setup the pod's init container runs, twice: the second finds everything as the first left it.
# Django's shell tells what it imported before the script's own line
echo "Setting up the error tracker twice"
docker volume create "$errors_data" >/dev/null
setups=()
for _ in 1 2; do
  setups+=("$(docker run --rm "${tracker_env[@]}" --entrypoint sh "$tracker" -c \
    'bugsink-manage migrate >/dev/null && bugsink-manage shell < /opos/provision.py' 2>&1 |
    grep '^provision:' || true)")
done
if [ "${setups[0]}" != "provision: 4 projects, 2 tokens, Discord off" ] ||
  [ "${setups[1]}" != "${setups[0]}" ]; then
  printf '%s\n---\n%s\n' "${setups[0]}" "${setups[1]}" >&2
  echo "The error tracker's setup did not end the same twice" >&2
  exit 1
fi
# A new issue alerts of the API alone, which no stranger can send to; anyone can open one in a
# frontend's project through the tunnel. Each project alerts of a regression and of an unmuting
alerts=$(docker run --rm "${tracker_env[@]}" --entrypoint bugsink-manage "$tracker" shell -c "
from projects.models import Project
print('alerts:', *(f'{p.slug}={p.alert_on_new_issue:d}{p.alert_on_regression:d}{p.alert_on_unmute:d}'
  for p in Project.objects.filter(is_deleted=False).order_by('id')))" 2>&1 | grep '^alerts:' || true)
if [ "$alerts" != "alerts: api=111 portal=011 panel=011 admin=011" ]; then
  echo "$alerts" >&2
  echo "The error tracker's projects alert otherwise than the setup means them to" >&2
  exit 1
fi

echo "Starting the error tracker as its pod does"
docker network create "$errors_network" >/dev/null
docker run --rm -d --name "$errors" --network "$errors_network" --network-alias errors \
  -p 127.0.0.1::8000 "${tracker_env[@]}" --entrypoint sh "$tracker" /opos/start.sh >/dev/null
errors_at=$(docker port "$errors" 8000/tcp | head -n 1)
for _ in $(seq 60); do
  curl -fsS -o /dev/null -H 'Host: localhost' "http://$errors_at/health/ready" 2>/dev/null && break
  sleep 1
done
answer_errors() {
  curl -s -o /dev/null -w '%{http_code}' -H "Host: errors:8000" "$@"
}

# An error of the portal's project, signed with the key the API's DSN carries, as the API sends it
event_id=0123456789abcdef0123456789abcdef
envelope=$(printf '%s\n%s\n%s\n' \
  "{\"event_id\":\"$event_id\",\"dsn\":\"http://$errors_key@errors:8000/2\"}" \
  '{"type":"event"}' \
  "{\"event_id\":\"$event_id\",\"platform\":\"javascript\",\"level\":\"error\",\"exception\":{\"values\":[{\"type\":\"Error\",\"value\":\"The images check failed on purpose\"}]}}")
status=$(answer_errors -X POST --data-binary "$envelope" \
  -H "X-Sentry-Auth: Sentry sentry_key=$errors_key, sentry_version=7" \
  "http://$errors_at/api/2/envelope/")
if [ "$status" != 200 ]; then
  echo "The error tracker answered an error with $status, not 200" >&2
  exit 1
fi

# The upload of the source maps, from the portal's image as the Job's init container copies them
echo "Uploading the portal's source maps to the error tracker"
docker volume create "$errors_maps" >/dev/null
docker run --rm -u 0 -v "$errors_maps:/out" --entrypoint sh opos-portal:check -c 'chown 1000 /out'
docker run --rm -u 1000 -v "$errors_maps:/out" --entrypoint sh opos-portal:check -c \
  'mkdir /out/portal && cp /srv/assets/*.js /maps/assets/*.map /out/portal/'
if ! log=$(docker run --rm --network "$errors_network" -v "$errors_maps:/maps" \
  -e SENTRY_URL=http://errors:8000 -e SENTRY_AUTH_TOKEN="$upload_token" opos-sourcemaps:check 2>&1); then
  echo "$log" >&2
  echo "The upload of the portal's source maps failed" >&2
  exit 1
fi

# What mise run errors reads: the issues, with the token that reads alone; the upload's may not
issues=""
for _ in $(seq 30); do
  issues=$(curl -fsS -H "Host: errors:8000" -H "Authorization: Bearer $read_token" \
    "http://$errors_at/api/canonical/0/issues/?project=2" 2>/dev/null || true)
  grep -q 'The images check failed on purpose' <<<"$issues" && break
  sleep 1
done
if ! grep -q 'The images check failed on purpose' <<<"$issues"; then
  echo "$issues" >&2
  echo "The token that reads did not list the error the tracker took" >&2
  exit 1
fi
status=$(answer_errors -H "Authorization: Bearer $upload_token" \
  "http://$errors_at/api/canonical/0/issues/?project=2")
if [ "$status" != 403 ]; then
  echo "The token that uploads read the issues: $status, not 403" >&2
  exit 1
fi

# The daily retention, one pass of it in the pod as the cluster runs it: the error, made 13 days old,
# stays, and made 15 days old goes, its issue with it
echo "Keeping the error tracker's errors 14 days"
age_errors() {
  docker exec "$errors" bugsink-manage shell -c "
from datetime import timedelta
from django.utils import timezone
from events.models import Event
from issues.models import Issue
then = timezone.now() - timedelta(days=$1)
Event.objects.update(digested_at=then, ingested_at=then)
Issue.objects.update(first_seen=then, last_seen=then)" >/dev/null 2>&1
}
kept_errors() {
  local issues
  issues=$(curl -fsS -H "Host: errors:8000" -H "Authorization: Bearer $read_token" \
    "http://$errors_at/api/canonical/0/issues/?project=2") || return 1
  grep -c 'The images check failed on purpose' <<<"$issues" || true
}
for age in 13 15; do
  age_errors "$age"
  if ! log=$(docker exec "$errors" sh /opos/retention.sh once 2>&1); then
    echo "$log" >&2
    echo "The error tracker's retention failed" >&2
    exit 1
  fi
  if ! kept=$(kept_errors); then
    echo "The token that reads did not list the issues after the retention" >&2
    exit 1
  fi
  if { [ "$age" = 13 ] && [ "$kept" != 1 ]; } || { [ "$age" = 15 ] && [ "$kept" != 0 ]; }; then
    echo "The error tracker's retention kept $kept errors $age days old" >&2
    exit 1
  fi
done

echo "The images build, the api resolves its imports, the tools run past pnpm's check, the backup holds its tools, the frontends serve their routes with their commit, behind basic auth when asked, and the portal's pages come with their head and the portal's own bundles, or without it when the server beside the portal is gone; the error tracker sets itself up twice the same, alerts of the API's new issues alone, takes an error, the portal's source maps and a read, and keeps an error 14 days"
