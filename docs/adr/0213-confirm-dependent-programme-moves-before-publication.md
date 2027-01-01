# 0213. Confirm dependent programme moves before publication

- Status: Proposed
- Date: 2026-12-31

## Context

An urgent correction publishes one occurrence. Releasing half of a room swap could
send attendees to an occupied room. In MVP 1 an editor or an import supplies building
and room labels. Two similar labels can describe different places, and some rooms
can host parallel activities. The [publication checks](../briefs/0004-programme-across-convention-scales.md#publication-checks)
require a warning for possible collisions and joint publication for dependent moves.

## Decision

Compare the saved moves with the published schedule using building, room and overlapping
times. Suggest potential dependencies for review, including moves entered separately and
moves staged by import. Allow an edition editor to link moves manually. Only a confirmed
dependency requires joint publication. A possible overlap alone remains a warning.

In MVP 1 refuse either urgent half of a confirmed swap. Direct the editor to the full
release and validate the resulting schedule together. Recheck the affected moves when
they change. Use room identities as they become available in MVP 2. Publishing a group
without the rest of the draft belongs to the full platform.

## Alternatives

- Manual links alone leave the editor to discover every swap, including imported ones.
- Automatic blocking from names treats a text match as proof of exclusive use.
- Warnings alone let an editor publish one side even after the team confirmed a dependency.

## Consequences

[P3](../specs/0038-programme-releases.md#dependent-moves) needs a shared, scoped record
of confirmed links. Preview and commit must agree on the affected assignments. Changing
a filter cannot hide the other half. Editors may need to finish unrelated work before a
full release. This decision awaits team acceptance and implementation.
