#!/bin/sh
# Production's backup (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/adr/0136-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md,
# docs/specs/0020-production-deployment.md, B1, B5 and X4), encrypted to the backups' age public key
# before it leaves the job and uploaded into the backups bucket. `backup` dumps public, auth and
# drizzle on its schedule, `backup release` before a release, each named apart; `backup files`
# archives the bucket of uploaded files.
#
# libpq reads the connection from PG* and verifies the server against PGSSLROOTCERT; rclone reads
# the bucket of uploaded files from RCLONE_CONFIG_FILES_*; the backups bucket's key reaches curl on
# stdin. No secret is an argument of a command.
set -eu

reason=${1:-scheduled}
backups='BACKUP_RECIPIENT BACKUP_ENDPOINT BACKUP_REGION BACKUP_BUCKET BACKUP_ACCESS_KEY_ID BACKUP_SECRET_ACCESS_KEY'
case $reason in
  scheduled | release)
    required="PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT $backups"
    ;;
  files)
    required="FILES_ENDPOINT FILES_REGION FILES_BUCKET FILES_ACCESS_KEY_ID FILES_SECRET_ACCESS_KEY $backups"
    ;;
  *)
    echo "backup takes scheduled, release or files, not '$reason'" >&2
    exit 1
    ;;
esac

for name in $required; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    echo "backup needs $name" >&2
    exit 1
  fi
done
if [ "$reason" != files ] && [ "$PGSSLMODE" != verify-full ]; then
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
time=$(date -u +%Y-%m-%dT%H%M%SZ)

# Only ciphertext is uploaded. POSIX sh has no pipefail, so the status of what feeds age comes back
# through a file.
if [ "$reason" = files ]; then
  name="$time-files.tar.age"

  export RCLONE_CONFIG_FILES_TYPE=s3 \
    RCLONE_CONFIG_FILES_PROVIDER=Scaleway \
    RCLONE_CONFIG_FILES_ENDPOINT="$FILES_ENDPOINT" \
    RCLONE_CONFIG_FILES_REGION="$FILES_REGION" \
    RCLONE_CONFIG_FILES_ACCESS_KEY_ID="$FILES_ACCESS_KEY_ID" \
    RCLONE_CONFIG_FILES_SECRET_ACCESS_KEY="$FILES_SECRET_ACCESS_KEY"
  if ! rclone copy "files:$FILES_BUCKET" "$dir/files"; then
    echo 'copying the bucket of uploaded files failed: nothing uploaded' >&2
    exit 1
  fi
  {
    status=0
    tar -C "$dir/files" -cf - . || status=$?
    echo "$status" > "$dir/status"
  } | age --encrypt --recipient "$BACKUP_RECIPIENT" --output "$dir/upload"
  if [ "$(cat "$dir/status")" != 0 ]; then
    echo 'archiving the uploaded files failed: nothing uploaded' >&2
    exit 1
  fi
  rm -rf "$dir/files"

  # Scaleway takes at most 5 GB in one upload
  if [ "$(wc -c < "$dir/upload")" -gt 5000000000 ]; then
    echo 'the archive of the uploaded files is over 5 GB, more than one upload takes: nothing uploaded' >&2
    exit 1
  fi
else
  name="$time-$reason.dump.age"

  {
    status=0
    pg_dump --format=custom --no-owner --schema=public --schema=auth --schema=drizzle || status=$?
    echo "$status" > "$dir/status"
  } | age --encrypt --recipient "$BACKUP_RECIPIENT" --output "$dir/upload"
  if [ "$(cat "$dir/status")" != 0 ]; then
    echo 'pg_dump failed: nothing uploaded' >&2
    exit 1
  fi
fi

printf 'user = "%s:%s"\n' "$BACKUP_ACCESS_KEY_ID" "$BACKUP_SECRET_ACCESS_KEY" |
  curl --fail --silent --show-error --aws-sigv4 "aws:amz:$BACKUP_REGION:s3" -K - \
    --upload-file "$dir/upload" "$BACKUP_ENDPOINT/$BACKUP_BUCKET/$name"
echo "uploaded $name"
