# 0105. Build the frontends from shadcn/ui, with a look the team designs itself

- Status: Accepted
- Date: 2026-11-26

## Context

The panel, the portal and the admin application build their screens from shadcn/ui components, and
no design of them exists. The documents left the look to a designer: screens were to follow the
designer's designs, the tokens held a published tweakcn theme in the meantime, a palette of the
team's own was turned down as a look invented before any design exists, and a component was to
stay as the CLI writes it until that design asked for more
([0090](0090-build-the-frontends-from-shadcn-ui-with-tweakcns-amber-minimal-theme-until-a-design-exists.md)).

The team decided that the designer joins at the very end, and that the interface has to look good
long before that. So the team settles the look itself, all of it and now: the direction, the
palette, the typography, the spacing, the shape of the components. None of it is settled yet, and
the team expects what it settles to keep changing while the screens are built.

## Decision

- The team designs the interface itself, and every screen is built to that design, with real
  copy. None is left as a placeholder for the designer.
- The designer joins at the end, to a product that is already designed. The graphics stay theirs:
  images, illustrations, logos and icons come from the designer or a licensed icon set, never from
  a generative model.
- The design is the team's to change. Its direction and its values are held by the code and are no
  part of this record: the palette, the fonts, the sizes, the shadcn/ui style, the icon set,
  whether the applications share one look. A change of them needs no record.
- Under any look, the screens are built from shadcn/ui components on Base UI, which each
  application's pinned CLI copies into its `src/shared/ui`.
- The look is held in the tokens of `src/styles.css`, under shadcn/ui's names, and a screen is
  styled through them.
- A component stays as the CLI writes it, but for formatting, lint fixes, its own texts moved into
  Lingui macros and the classes the design needs where the tokens cannot say it. What an
  application needs beyond a component is a composition in a file of its own.
- Every pair of tokens that carries text keeps 4.5:1 in the light and in the dark theme.
- The fonts are packages of the applications, served from each application's own origin with the
  Latin Extended letters Polish needs.

The rules are in [ARCHITECTURE.md, Frontends](../ARCHITECTURE.md#frontends) and
[PRODUCT.md 8](../PRODUCT.md#8-design-and-public-image).

## Alternatives

- **Leaving the look to the designer**, the previous state. With the designer coming last, a
  published theme nobody chose as a design would be the product's look for the whole time it is
  built and shown.
- **Building the screens after the designer's design.** The designer joins at the end; the screens
  are built before.
- **Naming the look in a record**, as the previous record named its theme. That theme was replaced
  within days and the record went on naming the old one; a look the team is still settling will
  change far more often.
- **A design held to the tokens alone**, every component left as the CLI writes it. A component's
  sizes, spacing and states are classes, not tokens: such a design could change colors, radius and
  fonts and nothing else, and the portal's controls would stay at the height the library gives
  them where a phone needs a larger target.
- **Graphics from a generative model, now that the team designs.** Designing the interface is
  work in code and tokens. An image, a logo or an icon is the designer's, and one a model made is
  what the rule on the public image keeps out.

## Consequences

- Nothing of the look is settled when this record is written. The tokens hold a published tweakcn
  theme, which the team's design starts from or replaces.
- A component whose classes depart from upstream shows the departure in
  `shadcn add <name> --diff`, and an update from upstream brings it back by hand.
- What the designer changes at the end lands where the team's design does: in the tokens first, in
  a component's classes where the tokens cannot say it.
- Each application's `src/styles.test.ts` fails on a class Tailwind cannot build, on a font family
  a token names that no `@font-face` of the stylesheet loads with the Polish letters, and on a text
  token under 4.5:1 against its surface in either theme.
