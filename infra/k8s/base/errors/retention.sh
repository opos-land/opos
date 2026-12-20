#!/bin/sh
# Keeps what the error tracker holds MAX_EVENT_AGE_DAYS: once a day it deletes the older events,
# the issues left without an event that long and the source maps no event read that long, which
# Bugsink does only when asked (docs/adr/0192-track-errors-with-bugsink-in-the-cluster.md). The
# first run waits for the start to have migrated the database. A failed run is told and retried the
# next day.
set -u

sleep 600
while :; do
  bugsink-manage vacuum --file-max-days "$MAX_EVENT_AGE_DAYS" ||
    echo "retention: vacuuming events and files failed" >&2
  bugsink-manage vacuum --orphaned-issues --orphaned-issue-max-days "$MAX_EVENT_AGE_DAYS" ||
    echo "retention: vacuuming issues without an event failed" >&2
  sleep 86400
done
