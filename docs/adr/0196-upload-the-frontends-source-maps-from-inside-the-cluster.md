# 0196. Upload the frontends' source maps from inside the cluster

- Status: Accepted
- Date: 2026-12-20

## Context

A stack trace from a minified bundle names `index-3f2a.js:1:48213`. The error tracker
([0193](0193-track-errors-with-bugsink-in-the-cluster.md)) resolves it to the source with the
bundle's source map, matched by a debug ID written into the bundle and its map when it is built,
and uploaded to it with Sentry's command-line tool.

The frontends built their source maps and served them beside the bundles, to anyone. CI releases by
pushing images and writing the release branch; it holds no access to the clusters
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)), and
the tracker has no public host.

## Decision

- `@sentry/vite-plugin` writes a debug ID into each bundle and its map at build. It never uploads,
  creates no release and its telemetry is off, so a build sends nothing to Sentry.
- No frontend serves a `.map` file. Each web image keeps the maps of its own build in a directory
  outside what it serves, so a map always comes from the build of the bundle it describes.
- A release builds one more image, `opos-sourcemaps`: Node and Sentry's command-line tool at the
  lockfile's version, its telemetry off. Argo CD runs it as a Job after each sync; the Job's init
  containers copy each frontend's bundles and maps from the release's web images, and the Job
  uploads them to the frontend's project in the tracker with a token that may only upload.
- The API needs no upload: it runs with Node's source maps, so its stack traces name its sources.

## Alternatives

- **Uploading from CI.** CI would need a route into the cluster or a public host for the tracker.
- **Keeping the maps served and letting the tracker fetch them.** Bugsink does not fetch maps, and
  a served map gives anyone the frontends' sources with their comments.
- **The maps in the uploading image, from a build of their own.** Its bundles would match the served
  ones only as long as the build is reproducible; a map from another build resolves nothing.
- **Uploading when the tracker starts.** Its image would change with every release and restart it,
  and its start would depend on the release's files.

## Consequences

- A release has one more image to build and push, and the production release's rollback checks it
  is there. Each web image is larger by its maps, which it never serves.
- A failed upload fails the sync's hook while the release runs on; the errors of that release show
  minified frames until the next one.
- Bugsink keeps a map for 14 days after it was last read, as long as the events.
