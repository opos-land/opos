# 0156. Show a wait as a skeleton of what comes

- Status: Accepted
- Date: 2026-12-06

## Context

Every wait of the panel, the portal and the admin application showed one line, "Loading…", in a
status. A page that waited for its data returned that line alone, so its heading and its frame came
with the data and the page jumped when they did. The team wants the three applications to look
current, and a skeleton shaped like the content is how current interfaces wait.

A skeleton brings its own hazards: it flashes for a wait too short to see, it pulses for someone
whose system asks for reduced motion, a screen reader reads it block by block, and a part that
usually ends empty leaves a gap when its skeleton vanishes.

## Decision

A wait shows the skeleton of what comes, in the place where it will stand: a table where a table
comes, a form where a form comes, the frame and its menu where the frame comes. What a page knows
before its data, such as its title, is drawn for real during the wait.

One `Loading` of the application's `shared/ui` makes one wait: a single status a screen reader
reads once, and the blocks hidden from it and from the keyboard. A wait inside another announces
nothing of its own, so one status stands per wait however the shapes nest. Every `isPending` check
stays where it was; only what it returns changes, and the way data is read does not. The shapes
live in `shared/ui`, and a shape of a feature's own content, such as the portal's directory of
editions, in that feature.

The blocks of a first wait appear after a short delay, by CSS alone, so a quick answer never flashes
them. A wait that mounts while another shows, or a moment after one ended, shows its blocks at once,
and so do the blocks of a slot outside any wait, which decide the same when they mount; a deep link
that passes the session, the memberships, the tenant and the edition in turn keeps the shape of the
frame and one picture of the sidebar's menu, and does not blink between the steps. Under reduced motion the delay
holds, so a quick answer still never flashes, and the blocks appear without the fade and stand
still.

A slot that nearly always fills, such as the panel's sidebar menu and area switcher or the portal's
header link and profile summary, shows a skeleton with no status of its own. A slot that usually
ends empty, such as a visitor's own orders on a convention's page, shows nothing, since a skeleton
that then vanished would itself move the page.

The rule is in [ARCHITECTURE.md, Frontends](../ARCHITECTURE.md#frontends).

## Alternatives

- **One generic skeleton, a few grey bars where "Loading…" was.** One component, but every wait
  looks the same, and a heading the page knows still jumps in with the data.
- **Suspense and route loaders, with a route's fallback as its skeleton.** Moves every read to
  `useSuspenseQuery` or a loader and rewrites the reading and the permission checks of every page:
  an architecture change for a change of look.

## Consequences

- A new wait returns a shape of `shared/ui`, or of its feature for the feature's own content,
  inside `Loading`; the type checker refuses the old `LoadingView`, which is gone.
- The blocks of a first wait wait for their delay, so a wait shorter than it shows only the status,
  which the tests keep finding as "Loading…".
- Under reduced motion the blocks keep their delay, then appear without the fade and stand still.
- The blocks are inert as well as hidden, so a box that scrolls inside them, such as a table's,
  takes no focus from the Tab key.
- The three applications hold their own copies of `loading.tsx`, its test and `skeleton.tsx`, with
  the same waiting logic, kept identical on purpose so that they can later move into one shared
  package; `scripts/frontend-copies.test.mjs` fails on a copy that drifts.
- The portal's document is still blank until its JavaScript runs; no skeleton is drawn in
  `index.html`.
- A page whose wait ends on "no permissions" or an error replaces its skeleton as it replaced the
  line.
- A page that announces one wait for several sections subscribes to the reads those sections run,
  which the query cache answers once, so no request changes (the panel's shop settings page does
  so).
