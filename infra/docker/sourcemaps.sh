#!/bin/sh
# Uploads the source maps of each frontend to the error tracker
# (docs/adr/0195-upload-the-frontends-source-maps-from-inside-the-cluster.md). The sourcemaps
# Job's init containers copy the bundles and the maps of each web image of the release into a
# directory of MAPS named as the application's project; this sends each to SENTRY_URL with
# SENTRY_AUTH_TOKEN, a token that may only upload. The tracker matches a map to an event by the
# debug ID the build wrote into both.
set -eu

MAPS=${MAPS:-/maps}
: "${SENTRY_URL:?sourcemaps needs SENTRY_URL, the error tracker}"
: "${SENTRY_AUTH_TOKEN:?sourcemaps needs SENTRY_AUTH_TOKEN, a token that may upload}"
# Bugsink has no organizations, and the tool asks for one
export SENTRY_ORG=bugsinkhasnoorgs

uploaded=0
for dir in "$MAPS"/*/; do
  [ -d "$dir" ] || continue
  app=$(basename "$dir")
  echo "Uploading the source maps of $app"
  SENTRY_PROJECT=$app node /opt/sentry/dist/bin.cjs sourcemap upload "$dir"
  uploaded=$((uploaded + 1))
done
if [ "$uploaded" = 0 ]; then
  echo "sourcemaps found no application's maps under $MAPS" >&2
  exit 1
fi
