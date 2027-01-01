# 0207. Preserve programme reads and retire direct writes before migrating drafts

- Status: Proposed
- Date: 2026-12-31

## Context

The [programme contract](../../packages/contract/src/program.ts) writes the rows served by
the public API. A saved change can reach attendees immediately. The old client supplies no
draft revision and replaces the whole speaker list by account email. Hiding the screens under
[ADR 0133](0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)
leaves the API available. Application source alone cannot rule out external clients.

## Decision

Keep the public list, item links, public detail, likes and personal schedule under their
existing visibility rules. Retain the authorised organiser read during the transition with
field visibility enforced. Inventory callers, including integrations, and coordinate the
change with active writers. No fixed waiting period applies.

Before copying data, retire direct creation, editing, deletion and speaker replacement by
email. Drain in-flight writes and refuse old requests explicitly after access checks.
Only the revision-aware draft API may edit programme content after cutover.

## Alternatives

- Removing all old routes breaks existing reads and links unnecessarily.
- Running both writing models allows clients to bypass publication checks.
- Translating old writes into drafts silently changes what success means and supplies no
  revision with which to detect a stale edit.

## Consequences

This transition awaits implementation in [P1](../specs/0036-programme-occurrences-and-draft-editing.md#migration-and-rollback).
Clients that edit content must migrate or stop writing. Rollback must preserve saved drafts
and keep direct writes disabled. Remove temporary handlers only after verifying the new path
and accounting for the remaining clients. Programme screens remain hidden pending the rebuild.
