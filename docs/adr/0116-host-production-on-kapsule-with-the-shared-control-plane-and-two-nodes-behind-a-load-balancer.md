# 0116. Host production on Kapsule with the shared control plane and two nodes behind a load balancer

- Status: Accepted
- Date: 2026-11-30

## Context

[0033](0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md) left
production's hosting open, for a record of its own before its first deployment. Production must stay
up when one machine is lost, which takes at least two of them behind a load balancer. It must run in
the EU and add no provider beyond those the team already manages. The budget is about €50–60 a
month before VAT. Scaleway already holds production's secrets, bucket and mail
([0036](0036-keep-every-secret-in-scaleway-secret-manager-and-give-ci-only-the-values-it-uses.md),
[0069](0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md)). Its
Serverless Containers cannot stand behind a load balancer with the certificates production needs.
[Brief 0003 Production hosting: Cloud Run against Kapsule](../briefs/0003-production-hosting.md)
compared the candidates that remained.

Scaleway's Kubernetes, Kapsule, bills a cluster's nodes at the price of their Instances. Its
Mutualized control plane costs nothing, has one API server and no SLA. If that control plane stops,
the running pods keep serving, and only deploys and rescheduling wait. Its nodes have no IPv6 and,
by default, a dynamic public IPv4 each that serves their outbound traffic alone.

The organisation is granted no Kapsule cluster in `fr-par`, and is granted them in `nl-ams`, whose
round trip to the database in Frankfurt is as short. The prices, from Scaleway's public catalog on
2026-11-30, are the same in `fr-par-1` and `nl-ams-1`, monthly at 730 hours:

| Item                                 | Per month |
| ------------------------------------ | --------- |
| two DEV1-M nodes (3 vCPU, 4 GB)      | €29.49    |
| an LB-S load balancer                | €16.79    |
| its IPv4                             | €3.65     |
| the two nodes' IPv4s                 | €7.30     |
| the nodes' system disks, 20 GB local | €1.43     |
| the Mutualized control plane         | €0        |
| **total**                            | **≈€59**  |

## Decision

- Production runs in a Kapsule cluster of its own in `nl-ams`, with the Mutualized control plane, in
  production's Scaleway project, in a Private Network. The project's other resources stay in
  `fr-par`.
- One pool of two DEV1-M nodes, with autohealing and automatic patch upgrades in a maintenance
  window. A node keeps its default public IPv4 for outbound traffic, and the cluster's security
  group refuses every inbound connection to it.
- A Scaleway load balancer, LB-S, sends the traffic of the four hosts to an ingress controller over
  the Private Network, with the PROXY protocol, so the API sees the visitor's address.
- The API, imgproxy, the portal, the panel, the admin application and the portal's head server run
  two replicas each, spread over both nodes. A node lost leaves every host answering.
- Certificates come from Let's Encrypt through cert-manager, by the HTTP challenge: the cluster holds
  no DNS credential.
- Production never shares a server with Dev, and Dev stays on its Coolify server.

## Alternatives

- **Cloud Run on GCP.** No cluster to keep up, but two warm instances for the same HA cost about
  twice as much. Scaling to zero would move the API's jobs out of the process and bring cold starts
  when a sale opens. GCP would also grow from an OAuth client into where production runs (brief
  0003).
- **Scaleway Serverless Containers.** They cannot stand behind a load balancer with production's
  certificates.
- **Kapsule's dedicated control plane.** It has an SLA and more than one API server, from €80 a
  month with a 30-day commitment: beyond the budget, for what a running cluster does not need.
- **Instances with Compose behind a load balancer.** About the same bill, but rolling deploys and
  node replacement scripted by hand.
- **Private nodes behind a Public Gateway.** One fixed outbound address for €22.63 a month against
  €7.30. Nothing needs a fixed address while a convention's Przelewy24 account admits any address.
- **Vercel or Cloudflare hosting.** Each would be one more provider to manage.

## Consequences

- One provider holds everything production runs on, under the OpenTofu provider already in use
  ([0035](0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)).
- The team keeps up Kubernetes: Kapsule ends the support of old minor versions, and the ingress
  controller, cert-manager and the other add-ons have upgrades of their own.
- The API runs as it does on Dev: its jobs stay in the process and are safe with several replicas
  ([spec 0004 Checkout and orders](../specs/0004-checkout-and-orders.md), Jobs).
- No IPv6: production reaches Postgres through Supavisor over IPv4
  ([0115](0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)). Two replicas,
  and a third during a rollout, share Supavisor's pool of each role, so a process's pools are sized
  within it.
- The API's outbound address changes when a node is replaced. A Przelewy24 account that admits only
  listed addresses cannot work until production gets a fixed one through a Public Gateway.
- The rate limiter counts in each process, so with two replicas every limit is about twice as high
  until it has a shared store ([0095](0095-count-a-rate-limit-against-what-a-request-proves.md)).
- With the control plane down, nothing deploys and a lost pod is not replaced. The load balancer and
  the pods on the remaining node keep serving.
- Not built yet: the cluster, its add-ons and the manifests
  ([spec 0017 Production deployment](../specs/0017-production-deployment.md)).
