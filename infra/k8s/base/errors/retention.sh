#!/bin/sh
# Keeps what the error tracker holds MAX_EVENT_AGE_DAYS: once a day it deletes the older events,
# the issues left without an event that long and the source maps no event read that long, which
# Bugsink does only when asked (docs/adr/0193-track-errors-with-bugsink-in-the-cluster.md). A vacuum
# that names no task runs every one but the issues left without an event, the old events at
# MAX_EVENT_AGE_DAYS among them. The first run waits for the start to have migrated the database. A
# failed part is told and the rest still runs; the pass is retried the next day. With `once` it runs
# one pass at once and ends failing when a part failed, as infra/docker/check.sh runs it.
set -u

pass() {
  failed=0
  bugsink-manage vacuum --file-max-days "$MAX_EVENT_AGE_DAYS" || {
    echo "retention: vacuuming events and files failed" >&2
    failed=1
  }
  bugsink-manage vacuum --orphaned-issues --orphaned-issue-max-days "$MAX_EVENT_AGE_DAYS" || {
    echo "retention: vacuuming issues without an event failed" >&2
    failed=1
  }
  return "$failed"
}

if [ "${1:-}" = once ]; then
  pass
  exit
fi

sleep 600
while :; do
  pass || :
  sleep 86400
done
