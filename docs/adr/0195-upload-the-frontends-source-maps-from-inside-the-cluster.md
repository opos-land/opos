# 0195. Upload the frontends' source maps from inside the cluster

- Status: Accepted
- Date: 2026-12-20

## Context

A stack trace from a minified bundle names `index-3f2a.js:1:48213`. The error tracker
([0192](0192-track-errors-with-bugsink-in-the-cluster.md)) resolves it to the source with the
bundle's source map, matched by a debug ID written into the bundle and its map when it is built,
and uploaded to it with Sentry's command-line tool.

The frontends built their source maps and served them beside the bundles, to anyone. CI releases by
pushing images and writing the release branch; it holds no access to the clusters
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)), and
the tracker has no public host.

## Decision

- `@sentry/vite-plugin` writes a debug ID into each bundle and its map at build. It never uploads
  and its telemetry is off, so a build sends nothing to Sentry.
- The images that serve the frontends hold no `.map` file.
- A release builds one more image, `opos-sourcemaps`: the three frontends' bundles and maps, from
  the same build as the served ones, and Sentry's command-line tool. Argo CD runs it as a Job after
  each sync, and the Job uploads each frontend's maps to its project in the tracker with a token
  that may only upload.
- The API needs no upload: it runs with Node's source maps, so its stack traces name its sources.

## Alternatives

- **Uploading from CI.** CI would need a route into the cluster or a public host for the tracker.
- **Keeping the maps served and letting the tracker fetch them.** Bugsink does not fetch maps, and
  a served map gives anyone the frontends' sources with their comments.
- **Uploading when the tracker starts.** Its image would change with every release and restart it,
  and its start would depend on the release's files.

## Consequences

- A release has one more image to build and push, and the production release's rollback checks it
  is there.
- A failed upload fails the sync's hook while the release runs on; the errors of that release show
  minified frames until the next one.
- Bugsink keeps a map for 14 days after it was last read, as long as the events.
