# 0212. Expire programme import data by purpose

- Status: Proposed
- Date: 2026-12-31

## Context

An organiser may need to resume a review the next day, download deferred additions or
check the outcome of an import after a lost response. The first two tasks need spreadsheet
values. Recovering a result and preventing a second application require much less data.
An edition may receive several revisions over a month.

## Decision

Discard the raw upload after parsing. Keep a review for 24 hours from creation. Successful
application closes it immediately. Retain only the permitted values for the deferred file
for 24 hours from commit and a minimal receipt with redacted error information for 30 days
from commit. These are elapsed periods. Reading, editing a review, downloading and retrying
never extend them. Require current access for every request. Enforce expiry before cleanup
and remove expired data even when the editor never returns.

## Alternatives

- An hour for each working set and one day for the receipt can interrupt an evening review
  and leave no evidence for the next correction cycle.
- A day for each working set and a week for the receipt misses later monthly reconciliation.
- A week for each working set and 90 days for the receipt retain input and operation details
  beyond the selected recovery windows.

## Consequences

[P2](../specs/0037-programme-import-and-reconciliation.md#import-retention) needs independent
expiry checks and cleanup for each purpose. After receipt expiry an old request cannot
create another import. A fresh comparison uses the surviving programme identities and
mappings. No temporary file acts as an archive. Follow the
[tenant isolation rules](../ARCHITECTURE.md#tenant-isolation) for cleanup and keep the
receipt free of cell contents. Implementation awaits acceptance.
