# 0224. Retain organisational report data by purpose

- Status: Proposed
- Date: 2027-01-01

## Context

A team can finish following up on a faulty lift long before it finishes
planning the next edition. A booking reference, the sender's email, a note
about the repair and evidence of a contact reveal serve different purposes.
Some cases remain active after the convention.

## Decision

Apply the [S6 schedule](../specs/0047-item-and-room-reports.md#report-retention)
from the first stage that collects each category. Use case resolution or
rejection as the starting event. Retain the reply email for 30 days, account
and ticket or booking links and correspondence for 90 days, and report text,
internal notes and status history for 12 months. Keep each contact access
record for 12 months from that access. Only irreversibly anonymised aggregate
statistics may remain indefinitely.

Review unresolved cases after 90 days of inactivity. A dispute can suspend
expiry for the affected data with a reason, an owner and a review date.
Reopening cannot recover erased data. A report never extends source retention.

Use the convention-approved defaults through the MVP stages. On the full
platform an authorised organiser can configure periods under [F11](../specs/0071-archive-and-retention-controls.md).
Require a reason for extensions and review exceptions separately.

## Alternatives

- Erasing all reports 30 days after the edition risks losing unresolved work.
- Keeping every field for a year retains contact information beyond follow-up.
- Requiring each convention to choose every period at launch makes basic
  reporting depend on configuring a full retention policy.

## Consequences

Expire each category independently of the case and of the source records.
Enforce expiry in delivery, history, exports and derived copies. Preserve the
separation between handling a case and revealing a contact under [0223](0223-separate-report-handling-from-sender-contact-access.md).
Test retries, holds and loss of a reply channel across stages.
