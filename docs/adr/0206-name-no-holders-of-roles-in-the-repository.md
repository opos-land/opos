# 0206. Name no holders of roles in the repository

- Status: Accepted
- Date: 2026-12-24

## Context

[0027](0027-name-the-holders-of-roles-in-contributors-md.md) made CONTRIBUTORS.md say who holds each
role the documents name, starting with the domain owner of each module. The team makes its decisions
together, while those tables read as if each part were one person's, and the repository is public.

## Decision

- No file says who holds a role, and CONTRIBUTORS.md is gone. The documents, the records, the specs
  and the briefs keep naming roles.
- People are named in two places alone: the authors in the copyright line of the
  [README](../../README.md), and the business that runs OPOS in the portal's legal documents
  ([0199](0199-name-the-business-that-runs-opos-in-its-privacy-policy.md)).
- The role of a domain owner and its rules stay ([PRODUCT.md 7](../PRODUCT.md#7-modules)): which
  modules wait for their owner is said there, and who the owner is, is asked of the team.

## Alternatives

- **A file with the team alone, without the owners of its parts.** It would tell a reader nothing
  they can act on, and still name people.
- **Drop the role of a domain owner too.** The rules of a module would again be anyone's guess; the
  role says whose knowledge they need, whoever holds it.

## Consequences

- The repository no longer tells whom to ask about a module: an agent asks the user it works with.
- The specs lose their links to CONTRIBUTORS.md, and the older records and briefs that mention it
  keep its name without a link.
- Whether the domain owner of tickets also owns attendee registrations stays open in
  [brief 0001](../briefs/0001-convention-shop.md), D15.
