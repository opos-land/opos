# 0192. Watch production from outside with Gatus on Dev's k3s

- Status: Accepted
- Date: 2026-12-19

## Context

Production's alerts are rules of its own Cockpit, which sends them by mail and to Discord
([0157](0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)). Everything that
raises one runs at Scaleway: the cluster, the agent that pushes metrics, Cockpit and its alert
manager. When Scaleway's region, Cockpit or the route from the agent to it fails, nothing fires and
no one is told: the silence looks like a healthy production. Production now holds real data, so
that gap is no longer acceptable.

Dev runs in a k3s VM on the team's own server, at another provider and on another network
([0158](0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)). The team stays within the
providers it has, and its one mail sender today is Scaleway's Transactional Email.

## Decision

- Gatus runs in Dev's cluster, in the namespace `watch`, and probes production from outside: the
  portal, the panel, the admin application and the API over https with their certificates, and the
  same names asked of one of Cloudflare's authoritative servers for the zone. Its alerts go to the
  operators' Discord channel, by a webhook of its own entered as a secret.
- Production's Cockpit always fires a rule named Heartbeat. Its alert manager, configured by
  `scripts/cockpit-alert-manager.mjs`, pushes it about every two minutes to an external endpoint
  of Gatus, `production_cockpit-heartbeat`, which fails and alerts within five to ten minutes of
  the last push, since Gatus checks on a fixed grid of its five-minute interval. That proves the
  rules, the alert manager and the route to Dev together, which a probe of Cockpit's API would not.
- The heartbeat token is a generated secret of production, `heartbeat-token`; an operator of both
  environments copies it into Dev, as the backups' read key is copied
  ([BACKUPS.md](../../infra/BACKUPS.md)). It travels in an `Authorization` header, never in the
  address ([0152](0152-carry-a-token-after-the-hash-never-in-a-path-or-a-query.md)).
- Production's Cockpit probes Gatus's health route and mails a warning, "The outside watcher on Dev
  does not answer", beside the ten-minute branch of the rule `ProductionAtRisk`, so that a dead
  watcher does not go unseen. It is a warning because Dev has no availability promise.
- Only `/health` and the push path are routed, at `watch.dev.opos.land`; Gatus's page, which lists
  every endpoint with its response times, is read through `kubectl port-forward`. It is not routed
  from outside the cluster; a workload of the shared cluster still reaches it, which it may, since
  it shows probes of public hosts and no secret.

## Alternatives

- **A second Cockpit, or a probe inside production's cluster.** Both fail with the provider they
  are meant to watch.
- **A paid status service.** A new provider and a new contract for a check Gatus does in a pod
  already paid for.
- **Another provider's free tier for a probe.** The team stays within GitHub, Scaleway, Supabase,
  GCP and its own server.
- **The heartbeat as Dev reading Cockpit's API.** That puts a credential of production on Dev, and
  it shows that Cockpit answers, not that an alert would leave it.
- **Alerts by mail from Gatus now.** No sender outside Scaleway exists yet, so a mail would pass
  through the provider being watched. [Issue 406](https://github.com/opos-land/opos/issues/406)
  holds it.

## Consequences

- Cockpit bills one more rule, Heartbeat, whatever it holds
  ([0157](0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)).
- An operator of both environments copies `heartbeat-token` from production into Dev's secrets and
  enters Dev's `watch-discord-webhook`; until then the watcher has no token and no webhook.
- The cluster's managers make the namespace `watch`; OPOS's unit only reads it.
- Dev has no promised availability, so a Dev outage silences the watcher: production's Cockpit
  mails a warning for that, and the alerts of Discord are all the watcher sends.
- A failure of the Discord channel is not seen by anyone; production's own critical alerts still
  reach the same channel and the operators' mail.
