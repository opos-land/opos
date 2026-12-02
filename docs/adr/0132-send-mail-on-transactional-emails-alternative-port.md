# 0132. Send mail on Transactional Email's alternative port

- Status: Accepted
- Date: 2026-12-02

## Context

The API sends its mail through Scaleway's Transactional Email over SMTP, with TLS from the first
byte on port 465. Scaleway drops outbound SMTP on ports 25, 465 and 587 from its own servers while
a security group keeps `enable_default_security` on, which every new group does. Production's
Kapsule nodes are such servers, under the security group Kapsule makes for the cluster
([0119](0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md)):
the API's connection to the relay timed out and no mail left production. Transactional Email also
listens on 2465, with TLS from the first byte, and on 2587, with STARTTLS, which the block leaves
open.

## Decision

- The mail unit hands every environment the relay's alternative port with TLS from the first byte,
  2465.
- The API speaks TLS from the first byte on 465 and 2465, and requires STARTTLS on any other port
  with credentials.

## Alternatives

- **Lift the SMTP block on the cluster's security group.** Scaleway lifts it only for an
  organisation it has verified, on request, and the group is the one Kapsule makes and owns: a
  setting changed by hand on it, outside the code, that a new cluster would lose.
- **The alternative port with STARTTLS, 2587.** Works with the API unchanged, but the greeting and
  the first commands travel in cleartext before the upgrade.

## Consequences

- Mail leaves production with no change to the cluster or its security group.
- Dev sends on the same port, so both environments reach the relay the same way.
- The API learns that 2465 speaks TLS from the first byte; the release that teaches it reaches
  production before the unit hands it the port.
