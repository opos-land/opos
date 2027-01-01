# 0215. Keep existing likes and refuse new ones after cancellation

- Status: Proposed
- Date: 2027-01-01

## Context

A like adds a programme item to an attendee's personal schedule. A published cancellation
keeps the occurrence and its link available so people who planned to attend can see the
change. Adding a cancelled occurrence to a new plan can suggest that it will still run.
The [public change rules](../briefs/0004-programme-across-convention-scales.md#48-notifications)
require the cancellation to remain visible.

## Decision

When cancellation is published, preserve every existing like and its contribution to the
public count. Keep the cancelled occurrence in each affected schedule and exclude it from
time conflicts. The owner can still remove the like. Refuse all new likes, including an
attempt to add the occurrence again after withdrawal. Apply the same rule to the list,
detail, personal schedule and API. A draft alone changes nothing.

## Alternatives

- Allowing new likes until the edition ends lets an attendee plan for a cancelled activity.
- Allowing only former owners to restore a withdrawn like makes identical actions depend
  on past choices and requires retaining evidence of those withdrawals.

## Consequences

[P5](../specs/0040-likes-and-personal-schedule.md#one-choice-per-account-and-occurrence)
must check the published state at the write boundary, including retries that race a
cancellation. Explain that withdrawal is irreversible before confirming it under
[ADR 0023](0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md). The public
link, cancellation and other attendees' choices survive withdrawal. Implementation
awaits team acceptance.
