# Ticket type notice

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0191](../adr/0191-give-a-ticket-type-a-notice-of-a-fixed-kind-that-checkout-shows.md)

## Goal

Sometimes a ticket type needs to tell its buyers something before they buy it, and a buyer who
misses it ends up with an order they did not want. For example, a speaker who has submitted a
programme item should wait to buy a ticket, because once the item is accepted they get a
discount code for it. Today an org can only put such a warning into the long description, where it
reads as one more paragraph.

This spec gives a ticket type an optional notice: a box of its own in checkout's first step, in
the kind the org chooses (information, warning or caution), with the kind's colour and icon, in
the manner of the alerts GitHub's Markdown draws. It refines the ticket types of
[catalog](0003-catalog.md) (T1) and serves step 4 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)).

A notice for the whole edition is a separate feature and not part of this spec.

## Business rules

| #   | Rule                                                                                                                                                                                           | Source     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| N1  | A ticket type may have a notice of up to 500 characters. An empty notice means the ticket type has none.                                                                                       | refines T1 |
| N2  | A notice has one of three kinds, which the org chooses: information, warning or caution. A new notice is information.                                                                          | new        |
| N3  | A notice is written in the same subset of Markdown as the long description ([0174](../adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md)): bold, italics, lists and links. | new        |
| N4  | Checkout's first step shows the notice of the ticket type chosen in a box of its own, set apart from the long description, above it. The box takes its kind's colour and icon.                 | new        |
| N5  | The box shows no title. Its kind is told by more than its colour: by its icon, and by its name for a screen reader.                                                                            | new        |
| N6  | The shop's ticket list and the edition page's ticket list do not show the notice.                                                                                                              | new        |
| N7  | The notice informs and blocks nothing: the buyer is not asked to confirm it, and the API places an order without regard to it.                                                                 | new        |
| N8  | Setting, changing or clearing a notice or its kind changes no order.                                                                                                                           | new        |

## Shape

| Table                | Level   | Change                                                                          |
| -------------------- | ------- | ------------------------------------------------------------------------------- |
| `ticket_types`       | edition | gains `notice`, text, not null, default `''`, checked at 500 characters at most |
| `ticket_types`       | edition | gains `notice_kind`, `notice_kind`, not null, default `info`                    |
| `notice_kind` (enum) | —       | new: `info`, `warning`, `caution`; `NOTICE_KINDS` of the contract               |

| Route                                                    | Permission    | Change                                                                                                    |
| -------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| ticket type create and update                            | tickets=write | take `notice`, trimmed, at most 500 characters, and `noticeKind`; empty and `info` when they are left out |
| ticket type read and list                                | tickets=read  | answer `notice` and `noticeKind`                                                                          |
| `GET /public/tenants/{slug}/editions/{editionSlug}/shop` | public        | answers each ticket type's `notice` and `noticeKind`                                                      |

The contract only gains fields, so the change does not break it.

- **Theme:** `packages/theme/src/theme.css` gains `info` and `warning` tokens, in light and dark,
  beside `destructive`, which caution takes. The box paints its kind's colour on its border and
  icon over a tint of it, and the notice's text in the foreground.
- **Portal, `shared/ui`:** `Alert` gains a variant for each kind, `info`, `warning` and `caution`,
  beside its `destructive` one: the first two styled through those tokens, `caution` through
  `destructive`.
- **Portal, checkout:** a `TicketTypeNotice` that draws the notice as the `Alert` of its kind, with
  the kind's icon from Material Symbols (`info`, `warning`, `report`) and the notice rendered by
  `FormattedText`. It stands in the ticket type's section of the first step, above the long
  description; a ticket type with a notice alone shows that section too.
- **Panel, the ticket type's form:** a "Notice" textarea under the long description, with the
  formatting hint the descriptions use, and a choice of its kind beside it.
- **Seed:** one ticket type of the demo edition has a warning notice, so that the panel and
  checkout show one.

## Tenant isolation and permissions

No new table and no new route. `notice` and `notice_kind` are columns of `ticket_types`, which the
tenant policy already covers. Their grants follow those of the long description, and the public
shop reads them the way it reads the descriptions.

Neither column enters `listedTicketSales`
([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)): no list shows the
notice (N6).

## Tests

- API: creating and updating a ticket type stores its notice and kind, and the list answers them.
  A notice over 500 characters is refused, and an unknown kind too; a notice and kind left out are
  stored empty and `info` (N1, N2). The public shop answers both. An order is placed for a ticket
  type with a notice as for one without (N7).
- Portal: checkout's first step shows the notice in the box of its kind, with its icon, its kind's
  name for a screen reader and its formatting, above the long description (N3–N5). A ticket type
  with an empty notice shows no box, and the lists show none (N6). `Alert`'s variants pass the
  accessibility check of the shop in light and dark.
- Panel: the form saves, shows and changes the notice and its kind, and its field takes at most
  500 characters, as the descriptions' fields take theirs.
- e2e: an org sets a warning notice in the panel, and checkout shows it.

## Out of scope

- A notice for the whole edition.
- A notice on an add-on or a merchandise item.
- The notice in the shop's lists, the order's email, on the order's page or on a ticket.
- A confirmation the buyer must tick before going on.
