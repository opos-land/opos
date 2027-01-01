# 0214. Check public programme versions while visible

- Status: Proposed
- Date: 2026-12-31

## Context

A visitor may leave the timetable or an item open while an editor moves or cancels an
occurrence. Mobile connections can be unreliable. The edition can have 1,000 items.
The [public change rules](../briefs/0004-programme-across-convention-scales.md#48-notifications)
require a consistent published view and an indication of the age of a cached copy.

## Decision

Check a lightweight public version indicator every five minutes before the edition
and every 30 seconds during it while the page is visible. After the edition, check on
opening and stop periodic checks. Revalidate immediately on return to a visible tab
and on reconnect. Keep manual refresh available. Suspend periodic checks in the
background. Use edition start and end instants for the transitions.

Fetch changed content only when needed. Preserve the visitor's context and announce
changes. Show the last successful refresh and identify a stale copy after failure.
Enforce current publication and privacy checks even when the version is unchanged.

## Alternatives

- Manual refresh alone can leave a visitor following obsolete directions.
- Downloading the whole programme every minute transfers unchanged content repeatedly.
- Server-sent events or WebSockets add connection management and recovery work to MVP 1.
  Revisit them if measurements show a need.

## Consequences

[P4](../specs/0039-public-programme-and-item-detail.md#checking-for-changes) needs
inexpensive validation, safe recovery from delayed responses and tests with controlled
time. Measure peak convention traffic before deployment. Detection also depends on
network availability and browser scheduling. A check neither subscribes the visitor
to reminders nor guarantees immediate delivery. Implementation awaits acceptance.
