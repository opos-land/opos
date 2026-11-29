#!/bin/sh
# Production's backup (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/specs/0017-production-deployment.md, B1 and X4): a dump of public, auth and drizzle,
# encrypted to the backups' age public key before it leaves the job, uploaded into the backups
# bucket. `backup` runs on its schedule, `backup release` before a release, each named apart.
#
# libpq reads the connection from PG* and verifies the server against PGSSLROOTCERT; the bucket's
# key reaches curl on stdin. No secret is an argument of a command.
set -eu

reason=${1:-scheduled}
case $reason in
  scheduled | release) ;;
  *)
    echo "backup takes scheduled or release, not '$reason'" >&2
    exit 1
    ;;
esac

for name in PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT \
  BACKUP_RECIPIENT BACKUP_ENDPOINT BACKUP_REGION BACKUP_BUCKET \
  BACKUP_ACCESS_KEY_ID BACKUP_SECRET_ACCESS_KEY; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    echo "backup needs $name" >&2
    exit 1
  fi
done
if [ "$PGSSLMODE" != verify-full ]; then
  echo "backup verifies the server: PGSSLMODE must be verify-full, not '$PGSSLMODE'" >&2
  exit 1
fi
case $BACKUP_RECIPIENT in
  age1*) ;;
  *)
    echo 'BACKUP_RECIPIENT must be an age public key, age1...' >&2
    exit 1
    ;;
esac

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
name="$(date -u +%Y-%m-%dT%H%M%SZ)-$reason.dump.age"

# The dump streams into age and only ciphertext reaches the disk. POSIX sh has no pipefail, so
# pg_dump's status comes back through a file.
{
  status=0
  pg_dump --format=custom --no-owner --schema=public --schema=auth --schema=drizzle || status=$?
  echo "$status" > "$dir/dump-status"
} | age --encrypt --recipient "$BACKUP_RECIPIENT" --output "$dir/dump"
if [ "$(cat "$dir/dump-status")" != 0 ]; then
  echo 'pg_dump failed: nothing uploaded' >&2
  exit 1
fi

printf 'user = "%s:%s"\n' "$BACKUP_ACCESS_KEY_ID" "$BACKUP_SECRET_ACCESS_KEY" |
  curl --fail --silent --show-error --aws-sigv4 "aws:amz:$BACKUP_REGION:s3" -K - \
    --upload-file "$dir/dump" "$BACKUP_ENDPOINT/$BACKUP_BUCKET/$name"
echo "uploaded $name"
