# 0210. Import programmes from TSV, CSV and XLSX files

- Status: Proposed
- Date: 2026-12-31

## Context

Organisers prepare schedules in different spreadsheets and use their own column headings.
The [UC-04 rehearsal](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-04--import-without-guessing)
uses TSV. The programme needs the same identity and conflict rules whichever tool produced
the schedule.

## Decision

In MVP 1 accept TSV, CSV and XLSX through one review and confirmation process. Offer a
downloadable XLSX template and let the editor map the columns of an existing sheet. Support
Polish characters and alternative CSV delimiters. Preview the changes and offer a downloadable
error report. Treat cells as data. Never execute formulas, macros or external references.
An organiser using Google Sheets can export a supported file. Direct synchronisation is deferred.

## Alternatives

- TSV alone requires every organiser to use the pilot's exchange format.
- Adding CSV alone still requires a separate conversion for an existing XLSX workbook.
- Connecting to Google Sheets in MVP 1 adds account access, ongoing synchronisation and
  conflict handling beyond a reviewed file import.

## Consequences

[P2](../specs/0037-programme-import-and-reconciliation.md#file-formats-and-column-mapping)
must test equivalent input across the three formats, including mapping, safe downloads and
the narrower public export. Verify library licences and resource limits before implementation.
This decision selects no dependency and grants no access to an external spreadsheet.
