# 0208. Preserve programme visibility without inventing release history

- Status: Proposed
- Date: 2026-12-31

## Context

The [edition](../../packages/db/src/schema/editions.ts) records its current publication
state. The [programme item](../../packages/db/src/schema/program-items.ts) has no history
of released content. An edition can be hidden after an attendee liked an item and its
contents can change while hidden. The stored row may differ from what the attendee saw.

## Decision

Preserve the visibility of the existing programme at migration. Keep the original links,
IDs, likes and speaker associations. Protect migrated items from permanent deletion through
the draft editor, including items in unpublished editions. Show their origin to organisers.
Keep hidden content private when the edition is published again. An authorised organiser
reviews the programme and explicitly publishes its first numbered version under the new
model. Migration itself creates no release, change notice or notification.

## Alternatives

- Converting everything to ordinary drafts removes public items and permits accidental deletion.
- Treating the edition flag as publication history misclassifies previously visible items.
- Reconstructing releases from timestamps, likes or incomplete archives can attribute the
  wrong text or time to a past publication. Keep verifiable archived evidence separate.

## Consequences

[P1](../specs/0036-programme-occurrences-and-draft-editing.md#migrated-occurrences) must
distinguish origin, current visibility and pending changes. The public API, likes and schedule
must enforce the same visibility boundary through migration and rollback under
[0207](0207-preserve-programme-reads-and-retire-direct-writes.md). P3 starts the new release
history with the first confirmed full release. Implementation awaits spec acceptance.
