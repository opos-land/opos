# 0172. Keep the look of the three frontends in one theme package

- Status: Accepted
- Date: 2026-12-12

## Context

The panel, the portal and the admin application share one look
([0105](0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md)): the same
fonts, the same core tokens of `:root` and `.dark`, the same radii and shadows and the same index
card. Each held them in its own `src/styles.css`, as three copies kept equal by hand and by a
reviewer. The designer's first brief for the portal changes the font, the colors, the radii and
the shadows at once, and further briefs are expected while the team settles the look: each would
have been the same edit in three files.

## Decision

- The look lives in `packages/theme`, in one stylesheet, `src/theme.css`: the fonts and their
  packages, the colors of both themes, the radii, the shadows, the index card and its tab, and the
  base rules every application applies.
- Each application's `src/styles.css` imports it after Tailwind and keeps only what it lays out on
  top of it, such as the portal's column and the maps, reading the theme's tokens.
- The package's own test holds what any look keeps: shadcn/ui's token names, every font family
  loaded with the Polish letters, and 4.5:1 for every pair of tokens that carries text, in both
  themes. Each application's test keeps building every utility its sources name that takes a
  color, a radius or a shadow from the theme, so that a token the theme drops fails there.
- A new look replaces the values of `theme.css`; a screen never names a value the theme does not
  hold.
- The type scale is a set of named steps (`text-display`, `text-body`, `text-label`, ...), each a
  size, a line height and a weight. The package also exports a `cn` that merges those steps as
  sizes, and each application's `tsconfig.json` resolves `cn` to it, so no import changes; the
  package's test keeps its list of steps equal to the theme's.

## Alternatives

- **Three copies kept equal.** Every change of the look is three edits, and a copy that drifts
  shows only in review.
- **A theme picked at run time**, the old look and the new loaded together and switched by an
  attribute. It ships two looks to every visitor and leaves one to remove once the team decides.
- **A shared UI package with the components as well.** It is the larger step the copied
  components wait for; the theme alone needs no build and no change of any screen.

## Consequences

- A change of the look is one edit, and it reaches the three applications at once; a look meant
  for one application only would need its own stylesheet again.
- `shadcn add` still writes into the application's `src/styles.css`; a token it adds belongs in
  `theme.css`.
- The font packages are the theme's dependencies, no longer the applications'.
- `cn` in the applications is the theme's, through a path of `tsconfig.json` that Vite and Vitest
  follow: a reader who opens the `cn` package's own documentation will not see the extra steps.
