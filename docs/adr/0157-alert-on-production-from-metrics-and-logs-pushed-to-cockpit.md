# 0157. Alert on production from metrics and logs pushed to Cockpit

- Status: Accepted
- Date: 2026-12-08

## Context

[Spec 0020](../specs/0020-production-deployment.md), Observing and B4, asks for alerts by mail when
the API is not ready, a pod restarts over and over, a sync of Argo CD fails or a backup is late. Its
cockpit unit turned on only the alerts Scaleway keeps ready for its products. These read only what
Scaleway collects itself. For Kubernetes that is three alerts: a node not ready, and the CPU and
memory of the control plane. None sees a pod, a job, Argo CD, the memory of a node or the
production Supabase project.

Cockpit takes metrics and logs pushed to a source of a project's own. It bills each million samples
of metrics (€0.15 in December 2026) and keeps them 31 days for free. Each source has a Mimir or Loki
ruler that takes rule groups over HTTP, signed with a Scaleway key. Each active rule is billed
€0.015 a day, whatever its expression holds, and each of Scaleway's own alerts turned on is billed
the same. What the rules fire goes through the project's alert manager to its contact points.
Cockpit does not run Grafana's own alert rules.

Supabase serves a project's metrics in Prometheus' format, refreshed once a minute: Postgres, its
connections and its size, and the disk and memory of the project's machine. The endpoint takes only
a secret key (`sb_secret_…`) as its password, and a secret key may do anything to the project's
Auth and data that the API's key may. The shared pooler, Supavisor, which production reaches in
session mode ([0115](0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)),
reports no metrics to a project on the Free plan
([0113](0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)). When it
refuses a client past its pool, only the API's error tells.

## Decision

- **One agent collects.** Alloy, which already ships the pods' logs, also scrapes, once a minute:
  - kube-state-metrics, for the workloads, jobs and nodes, and never a secret or a config map;
  - a node exporter on each node, on the pod's network, without the host's processes;
  - Argo CD's controller;
  - a probe of each host at its public address, through the load balancer;
  - Supabase's metrics endpoint.
- **It pushes only what a rule reads.** Each job keeps the metrics its rules name, by name, and
  nothing else. The agent pushes them to a metrics source of production's project, kept the 31 free
  days, with its token. That token writes logs and metrics, and nothing else.
- **The rules are files.** The rule groups lie in `infra/modules/cockpit/rules`, one group a file,
  for the metrics and for the logs. On every change, the cockpit unit replaces the namespace of
  OPOS's rules in each source's ruler with them, signed with the operator's own key, which reaches
  neither a plan nor the state.
- **Three rules hold every problem**, since a rule is billed whatever it holds: one for the
  problems that stop production, one for those that put it at risk, and one for the logs. Each
  problem is a branch of its rule's expression, joined by `or`, that names itself in a `problem`
  label, which the mail's subject shows. A branch that must hold a while counts its own minutes,
  as the rule's wait is shared.
- **Scaleway's own alerts stay off.** The rules see what they would: a node not ready, the load
  balancer through the probes of the hosts. Their alerts on the API server of the shared control
  plane are not ours to act on.
- **Supabase's metrics have a key of their own.** In production alone, the supabase unit makes a
  secret key, `opos_metrics`, and writes it into Secret Manager. The cluster-addons unit hands it to
  the agent alone. It is replaced with the API's key, and revoked without it.
- **The pooler is watched through the logs.** A Loki rule fires on the refusals of Supavisor and
  Postgres in the logs of OPOS's namespace.
- **The rules watch the agent too.** An alert fires when a job stops answering or its metrics stop
  arriving. Cockpit's rulers run outside the cluster, so the same alert tells when the whole
  cluster is down.

## Alternatives

- **Scaleway's ready alerts alone.** These see neither the pods, the backups, Argo CD nor
  Supabase, and they leave O2 and B4 unmet.
- **A rule for each problem.** Each alert would be named on its own and wait its own time, but
  sixteen rules and twelve of Scaleway's alerts would cost about €14 a month, against €2.65.
- **Grafana's own alert rules, through Grafana's OpenTofu provider.** Cockpit does not run them.
- **Prometheus and Alertmanager in the cluster.** These are more to run on two small nodes, and an
  alert would fall silent with the cluster it watches.
- **A monitoring or uptime service outside Scaleway.** This would be a new provider, for what Cockpit
  already does.
- **No Supabase metrics, so that no Supabase key lies in the cluster.** The first sign of too many
  connections, a full disk or the Free plan's size would then be the API failing.
- **A Postgres role with `pg_monitor`, read by a postgres exporter.** This needs one more role and
  one more exporter, and a database URL in the cluster beyond the tools and the backup. It still
  would not see the machine's disk and memory.
- **The API's secret key for the metrics.** Revoking the agent's key would then cut the API.
- **The rules through `mimirtool` and `lokitool`, a third-party OpenTofu provider, or Alloy's rule
  components syncing PrometheusRule objects.** These are one tool or provider more for two HTTP
  calls. The last would also put rule CRDs and a token that writes rules into the cluster.
- **The nodes' metrics from the kubelet, through the API server's node proxy.** That right lets
  its holder run commands in any pod of the node.

## Consequences

- Production's monitoring costs about €2.65 a month at December 2026's prices. Some 200 series at
  one sample a minute come to about 9 million samples, or €1.30. Three rules at €0.015 a day come to
  €1.35. A new problem is a branch of a rule and costs nothing; a new metric adds to the samples.
- A rule's expression is long, and a branch that does not parse stops every alert of its rule.
  Cockpit's ruler refuses such a group, so the cockpit unit's apply fails rather than leaving the
  rule broken.
- A process that takes over the agent holds a key with power over Supabase Auth and the database.
  The agent runs in a namespace of its own with the two exporters, and its key is revoked alone.
- The metrics key lies in the states of the supabase and cluster-addons units, as the API's key lies
  in the supabase unit's. It is replaced by raising `supabase.secret_key_version` and applying both
  units.
- Supabase calls its metrics endpoint beta, and its metrics' names may change. A renamed metric
  silences the rules that read it without any alert. After an upgrade by Supabase, the operators
  check that each metric a rule reads is still there.
- The probes run from inside the cluster through the load balancer. They see the load balancer, the
  ingress controller and the certificates, but not a fault between a visitor and Scaleway.
- The design is accepted but not yet built in production: the cockpit, supabase and cluster-addons
  units wait for an operator's apply. The first apply checks a test alert, the rules in each ruler
  and each metric a rule reads.
