#!/bin/sh
# Replaces the namespace opos of a Cockpit source's ruler with the rule groups of a directory, one
# group a file: the namespace goes as a whole, so that a group whose file was removed goes too, and
# each group is then set again. Cockpit takes the rules of Mimir's and Loki's HTTP APIs, signed in
# with a Scaleway key in X-Auth-Token, here the operator's own.
#
# Usage: rules.sh <source URL> <rules path> <directory>, with the key in SCW_SECRET_KEY.
set -eu

url=$1
path=$2
dir=$3
: "${SCW_SECRET_KEY:?the secret key of the operator}"

# Read the token from stdin so it stays out of curl's process arguments.
cockpit_curl() {
  curl -H @- "$@" <<EOF
X-Auth-Token: $SCW_SECRET_KEY
EOF
}

code=$(cockpit_curl -sS -o /dev/null -w '%{http_code}' -X DELETE "$url$path/opos")
case $code in
  200|202|204|404) ;;
  *)
    echo "Deleting the rules of $url$path/opos answered $code" >&2
    exit 1
    ;;
esac

for file in "$dir"/*.yaml; do
  cockpit_curl -sS --fail-with-body -X POST \
    -H 'Content-Type: application/yaml' \
    --data-binary "@$file" "$url$path/opos"
  echo "Set the rule group of $(basename "$file") at $url$path/opos"
done
