# 0191. Give a ticket type a notice of a fixed kind that checkout shows

- Status: Accepted
- Date: 2026-12-20

## Context

A convention needs to warn the buyers of a ticket type before they buy it. For example, a speaker
who has submitted a programme item should wait, because once the item is accepted they get a
discount code for it. A ticket type has two texts ([catalog](../specs/0003-catalog.md)): a short
description, plain and muted, beside its name in the shop's lists, and a long description in the
subset of Markdown
([0174](0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md)), at the top of
checkout's first step. A warning written into either reads as one more line of it, and a buyer who
misses it ends up with an order they did not want.

## Decision

A ticket type may carry a notice, apart from its descriptions
([ticket type notice](../specs/0033-ticket-type-notice.md)):

- It is a text of up to 500 characters in the same subset of Markdown, empty for none.
- Its kind is one of three, fixed by the platform: information, warning or caution. The kind is a
  Postgres enum, and each kind has a colour of the theme and an icon of the portal's icon set.
- Checkout's first step shows it in a box of its own, above the long description. The box has no
  title: its colour and icon tell the kind, and a screen reader reads the kind's name.
- The shop's ticket list and the edition page do not show it.
- It informs and blocks nothing: the buyer confirms nothing, and the API places an order without
  regard to it.

## Alternatives

- **Writing the warning into the descriptions.** It needs no code, but the short description is
  plain muted text in the lists and the long description one paragraph among others, so the
  warning does not stand out.
- **Showing the notice in the shop's lists as well.** A box on every card of the list would crowd
  it. The buyer reads the notice where they commit to the ticket type, before entering the ticket
  holder's details.
- **A colour the org chooses freely.** The look stays in the theme's tokens, one for the three
  applications ([0172](0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md)), and a
  colour of an org's own would escape them and their contrast checks. Three kinds name what a
  notice means; a colour does not.
- **A title naming the kind, as GitHub's alerts have.** It repeats what the colour and icon
  already say, and takes room on a phone.
- **A confirmation the buyer ticks before going on.** It would turn a notice into a rule of
  placing an order that the API enforces. A ticket type that must not be sold to someone is a
  matter for its age bands or its sale window, not for its notice.

A notice for the whole edition, above all its ticket types, is not turned down: it is a feature of
its own.

## Consequences

- A fourth kind is a new value of the enum, of the contract's `NOTICE_KINDS` and of the theme, with
  its contrast pairs in the theme's test. Removing a kind needs a migration that rewrites the rows
  that use it before the enum changes.
- The theme holds an `info` and a `warning` colour beside `destructive`, which a caution takes,
  and the portal's alert a variant of each kind.
- The notice changes no order: an order keeps what it was placed with whatever the notice says
  later.
- The panel's form says how to format the notice, as it does beside the long description.
