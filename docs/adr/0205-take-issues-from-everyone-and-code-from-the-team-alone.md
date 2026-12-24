# 0205. Take issues from everyone and code from the team alone

- Status: Accepted
- Date: 2026-12-23

## Context

The repository is public, and its README now addresses people outside the team. A public repository
is read as an invitation to send pull requests, while the code is under a licence that allows no
distribution ([0016](0016-license-the-code-as-polyform-internal-use.md)), and nothing says on what
terms the team would take someone else's code.

## Decision

- Only collaborators of `opos-land/opos` open pull requests, which GitHub enforces: the repository's
  `pull_request_creation_policy` is `collaborators_only`.
- Issues stay open to everyone, for bugs and ideas. A vulnerability goes through the channels of
  [SECURITY.md](../../SECURITY.md)
  ([0166](0166-take-vulnerability-reports-through-githubs-private-reporting-and-a-mail-address.md)).
- The README and [CONTRIBUTING.md](../../CONTRIBUTING.md) say both.

## Alternatives

- **Pull requests from everyone.** Each would need an agreement on the rights to its code, which the
  licence does not give the team, and a review by a team that has not planned the work.
- **Pull requests agreed in an issue first.** Fewer of them, with the same missing agreement.
- **Issues closed as well.** Organizers and attendees would lose the public place to report a bug.

## Consequences

- The rights to the code stay with its authors in the team, and no agreements with outside authors
  are needed.
- A fix someone outside the team proposes arrives as an issue, and the team writes its code.
- Taking outside code later needs terms for it first, and a record superseding this one.
