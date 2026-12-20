# 0193. Track errors with Bugsink in the cluster

- Status: Accepted
- Date: 2026-12-20

## Context

An error in the browser of a buyer, an org or an admin reaches nobody, and the API's unexpected
errors are only lines among the pods' logs in Cockpit
([0157](0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)), with no grouping,
no stack trace that survives minification and no release. Production holds real buyers' data, so
whatever keeps the errors must keep that data inside production.

Production runs on two DEV1-M nodes of a Kapsule cluster. On 2026-12-19 each node had 3,397 MiB
and at least 1,492 MiB free over the past 14 days. The Supabase project's size, egress and
connections are the quotas production runs out of first.

## Decision

- **Bugsink** tracks the errors of each environment, inside that environment's cluster: one
  container with its SQLite database on a volume of its own, one replica, at a pinned version.
  It takes the events of the `@sentry/*` SDKs (MIT), so the tracker can change later behind the
  same SDKs.
- **No public surface.** No host routes to it. The API sends to its Service inside the cluster,
  and a NetworkPolicy lets only the API and the Job that uploads source maps reach it. Operators
  open its web view through a `kubectl port-forward` under their own Scaleway key, so the
  operators' group in Scaleway IAM is the gate to it.
- **One account.** Bugsink signs in its own users and trusts no proxy or other identity, so it
  holds one account, the operators' address, with a generated password from Secret Manager.
  Registration is closed.
- **Set up by a script, never in its web view.** Bugsink makes project keys and API tokens only
  in its web view. A script run through `bugsink-manage shell` before each start writes them from
  Secret Manager through Bugsink's own models instead: the account, one team, a project for the
  API, the portal, the panel and the admin application at fixed ids, a token that only uploads
  source maps, a token that only reads issues, events and projects, and, where a webhook is given,
  a Discord alert on each project. Anything else it finds, it removes.
- **What it keeps.** Events are scrubbed of email addresses, tokens, request bodies, cookies,
  headers, the query of an address and the values of a failed or refused query by the API, before it
  sends its own and as it forwards the browser's. They are kept 14 days, as long as the pods' logs,
  and at most 1,000 per project: Bugsink drops the oldest past the count on its own, and its
  container runs `bugsink-manage vacuum` daily beside the server for the age, of the events, of the
  issues left without one and of the source maps.
- **Alerts.** A new issue of the API, and a regression and an unmuted issue of any project, mail the
  operators' address, and on production also reach the Discord channel of the critical alerts; a new
  issue of a frontend alerts no one, as anyone can open one through the tunnel
  ([0194](0194-send-the-frontends-errors-through-a-tunnel-on-the-api.md)), and the operators read
  those with `mise run errors`. Bugsink sends at most 60 mails an hour, through the API's relay. An
  alert names the issue, its error's type and scrubbed message, and links its page in the web view,
  which only the port-forward opens. A message may still quote a value a person typed that no rule
  recognises, and Discord is outside the EU: the privacy policy says both. Bugsink checks that a
  webhook is a well-formed address that resolves to a global one, when sent as when saved, and
  follows no redirect, and it sends to Discord's host alone.
- **State is disposable.** Events are not backed up; losing the volume loses only past errors,
  and the script sets up everything else again at the next start.
- **Dev** runs its own Bugsink, made the same way from the same manifests; its alert mails reach
  Mailpit, and it has no Discord alert.

## Alternatives

- **GlitchTip** (MIT). It needs Postgres, Valkey and a worker beside it. Production's Supabase
  must not hold them, since its quotas are the first to run out, and another database in the
  cluster is more to run than SQLite on a volume.
- **Sentry, self-hosted.** About 30 containers and 16 GB of RAM, more than both nodes hold.
- **Sentry's or another hosted service.** The events, with whatever the scrubbing misses, would
  leave production.
- **Cockpit's logs alone.** No grouping by error, no source-mapped stack traces of the frontends,
  and nothing from the browser at all.
- **Setting Bugsink up in its web view.** Every key and token would be made by hand and lost with
  the volume.

## Consequences

- **Licence.** Bugsink is under PolyForm Shield 1.0.0: any use but providing a product that
  competes with Bugsink, which OPOS does not. It is source-available, not OSI open source. It runs
  beside OPOS and is no dependency of its code, so `scripts/deps-licenses.mjs` does not judge it.
- **The script reads Bugsink's models**, which are not its published interface. A new version of
  Bugsink can break it, so `infra/docker/check.sh` sets up the pinned image with the script, twice,
  and sends it an event, before any version reaches a cluster.
- **Capacity.** It takes about 200 MiB on one node with two web workers. The container repeats the
  image's command to fix the workers at two, since Bugsink would start one per processor.
- **Cost.** The volume, 5 GiB of block storage at about €0.10 a GB a month on production; nothing on
  Dev.
- **Drain.** It has no PodDisruptionBudget: while its node is drained it may wait unscheduled, and
  errors sent meanwhile are lost.
- **Errors are no tracker** of [0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md):
  they serve the service the visitor asked for and stay inside production, but for the name of an
  issue in an alert; the privacy policy says so.
