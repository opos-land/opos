#!/bin/sh
# Production's backup (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md,
# docs/specs/0020-production-deployment.md, B1, B5 and X4), encrypted to the backups' age public key
# before it leaves the job and uploaded into the backups bucket. `backup` dumps public, auth and
# drizzle on its schedule, `backup release` before a release, each named apart; `backup files`
# archives the bucket of uploaded files.
#
# libpq reads the connection from PG* and verifies the server against PGSSLROOTCERT; rclone reads
# the bucket of uploaded files from RCLONE_CONFIG_FILES_* and writes an archive with the backups
# bucket's key from RCLONE_CONFIG_BACKUPS_*; the key reaches curl, which uploads a dump, on stdin.
# No secret is an argument of a command.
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
  # The archive goes into the backups bucket in parts as it is made, so neither one upload's 5 GB
  # nor scratch space for a copy of it bounds it: Scaleway takes 1000 parts, 62.5 GiB of 64 MiB
  # each, two held at once. rclone checks no bucket, and reads the archive back once it is whole to
  # learn what it stored, which an upload of unknown size asks whatever no_head says: the backup's
  # key reads the objects it can write
  # (docs/adr/0162-let-the-backups-key-read-back-what-it-uploads.md).
  export RCLONE_CONFIG_BACKUPS_TYPE=s3 \
    RCLONE_CONFIG_BACKUPS_PROVIDER=Scaleway \
    RCLONE_CONFIG_BACKUPS_ENDPOINT="$BACKUP_ENDPOINT" \
    RCLONE_CONFIG_BACKUPS_REGION="$BACKUP_REGION" \
    RCLONE_CONFIG_BACKUPS_ACCESS_KEY_ID="$BACKUP_ACCESS_KEY_ID" \
    RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY="$BACKUP_SECRET_ACCESS_KEY" \
    RCLONE_CONFIG_BACKUPS_NO_CHECK_BUCKET=true \
    RCLONE_CONFIG_BACKUPS_CHUNK_SIZE=64M \
    RCLONE_CONFIG_BACKUPS_UPLOAD_CONCURRENCY=2
  # The copy an upload keeps while imgproxy makes its image is no file
  if ! rclone copy --exclude '/*/*/*/upload' "files:$FILES_BUCKET" "$dir/files"; then
    echo 'copying the bucket of uploaded files failed: nothing uploaded' >&2
    exit 1
  fi

  # The upload ends only once the archive is whole: the pipe stays open until the archive's status
  # is known, and a failure stops the upload before its last part, so no part of an archive is ever
  # an object.
  mkfifo "$dir/archive"
  rclone rcat "backups:$BACKUP_BUCKET/$name" < "$dir/archive" &
  upload=$!
  {
    {
      status=0
      tar -C "$dir/files" -cf - . || status=$?
      echo "$status" > "$dir/status"
    } | age --encrypt --recipient "$BACKUP_RECIPIENT" || echo age > "$dir/status"
    if [ "$(cat "$dir/status")" != 0 ]; then
      kill "$upload" 2> /dev/null || true
    fi
  } > "$dir/archive"
  uploaded=0
  wait "$upload" || uploaded=$?
  # An upload that fails leaves tar and age writing to a closed pipe, so either step's failure
  # shows in both: the two statuses tell which came first.
  archived=$(cat "$dir/status")
  if [ "$archived" != 0 ] || [ "$uploaded" != 0 ]; then
    echo "archiving or uploading the uploaded files failed (archive $archived, upload $uploaded): nothing uploaded" >&2
    exit 1
  fi
  echo "uploaded $name"
  exit 0
fi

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

printf 'user = "%s:%s"\n' "$BACKUP_ACCESS_KEY_ID" "$BACKUP_SECRET_ACCESS_KEY" |
  curl --fail --silent --show-error --aws-sigv4 "aws:amz:$BACKUP_REGION:s3" -K - \
    --upload-file "$dir/upload" "$BACKUP_ENDPOINT/$BACKUP_BUCKET/$name"
echo "uploaded $name"
