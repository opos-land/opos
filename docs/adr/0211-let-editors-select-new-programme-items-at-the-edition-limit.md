# 0211. Let editors select new programme items at the edition limit

- Status: Proposed
- Date: 2026-12-31

## Context

An import can contain corrections and more new occurrences than an edition can still hold.
Only a new identity consumes the [B01 allowance](../briefs/0004-programme-across-convention-scales.md#9-worldcon-what-it-breaks).
The input file's order can change when an organiser sorts a spreadsheet. Another editor can
also consume the last available places between preview and confirmation.

## Decision

When all eligible new occurrences fit, keep the ordinary confirmation. Otherwise let the
editor select the new occurrences individually or in bulk, apply only the safe corrections,
or defer the import. Show the remaining allowance and offer a separate file of deferred
occurrences for later import. Recheck the selection against the limit at confirmation.
If fewer occurrences fit than selected, return the updated counts for a new decision.

## Alternatives

- Rejecting every new item wastes the available allowance and forces another upload.
- Taking the first rows automatically gives an incidental file order priority.
- Individual selection alone makes large sheets unnecessarily slow to review.

## Consequences

[P2](../specs/0037-programme-import-and-reconciliation.md#choosing-new-occurrences-at-the-limit)
must bind the selected rows to a preview revision, prevent silent substitutions and
distinguish deferred rows from errors. A preview reserves no capacity. The limit stays
in force while an organiser seeks an increase. Implementation awaits spec acceptance.
