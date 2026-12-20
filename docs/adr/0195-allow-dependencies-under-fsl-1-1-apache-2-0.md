# 0195. Allow dependencies under FSL-1.1-Apache-2.0

- Status: Accepted
- Date: 2026-12-20

## Context

A dependency comes only under a licence of the list in `scripts/deps-licenses.mjs`, and a licence
enters it only through a record that says why it lets OPOS keep its own licence
([0088](0088-allow-dependencies-only-under-listed-licences.md)).

The frontends' source maps need debug IDs written into the bundles and an upload to the error
tracker ([0196](0196-upload-the-frontends-source-maps-from-inside-the-cluster.md)).
`@sentry/vite-plugin` (MIT) does both and depends on `sentry`, Sentry's command-line tool, which
comes under the Functional Source License 1.1 with Apache 2.0 as its future licence
(`FSL-1.1-Apache-2.0`). So does `@sentry/cli`.

## Decision

- `FSL-1.1-Apache-2.0` joins the allowed licences.
- It grants any use but a **Competing Use**: making the software available to others in a
  commercial product or service that substitutes for it, substitutes for another product or
  service the licensor offers with it, or offers the same or substantially similar functionality.
  OPOS is a platform for running conventions; it uses the tool to build itself and offers nothing
  that does what the tool or the licensor's products do.
- It is not copyleft: nothing of OPOS has to be published under it, and OPOS keeps the PolyForm
  Internal Use License.
- Each version becomes Apache-2.0 two years after its release.

## Alternatives

- **Downloading the binary in the images outside the dependencies.** The licence is the same; it
  only hides the tool from the check and from Dependabot, and adds a checksum to keep by hand.
- **Writing the debug IDs and the upload ourselves.** The upload follows Sentry's chunked protocol
  for artifact bundles, which Bugsink implements as Sentry's tool speaks it; a copy of it would
  need keeping in step with both.
- **No source maps.** The frontends' stack traces would stay minified.

## Consequences

- `pnpm deps:licenses` passes the Sentry tooling, and any other package under this licence, as
  long as its use does not compete with its licensor's product.
- A package under another FSL variant, or under the Business Source License, still fails until a
  record of its own.
