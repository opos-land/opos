# 0153. Keep issues about unfixed weaknesses in a private repository

- Status: Accepted
- Date: 2026-12-05

## Context

The repository is public, so its issues are public too, and GitHub gives a public repository no
issue that only some people can see. Open work goes into issues, and most of it is fine to show:
product questions, features left for later, infrastructure still to build. A security review and
the work on production's infrastructure also turn up weaknesses that are not fixed yet, ways to
reach one system from another, and details of credentials and accounts. Filed in the public
tracker, each would point at an open hole until its fix is released.

## Decision

- The organisation keeps a private repository, `opos-land/opos-internal`, for issues alone.
- An issue that tells of a weakness not yet fixed, a way to attack the platform, a security
  finding, or the details of a credential, an account or an operator's access goes there.
  Everything else goes to `opos-land/opos`, which stays the place for public issues and triage.
- Public text (an issue, a commit, a PR, a document) may link an internal issue but never restates
  it. Once the weakness is fixed and released, the fix's PR may say what it closed.
- Issues already public stay where they are: moving them hides nothing that was shown and breaks
  the links that cite them.

## Alternatives

- **Draft security advisories of the public repository.** Private and made for this, but one per
  finding, with no labels, no ordinary issue references, and a shape that fits a vulnerability
  report rather than infrastructure work.
- **A private GitHub Project with draft items.** Private, but a draft item is no issue: it has no
  number to reference and no link from a PR.
- **Public issues worded vaguely.** The work stays findable only by those who already know it, and
  the wording still points at the weak place.
- **Making the repository private.** It is public on purpose, so that GitHub Actions stays free.

## Consequences

- Organisation members see the private repository through the organisation's base permission; an
  outside collaborator needs access granted to it.
- Work on a weakness spans two trackers: its issue is private, its PR public, and the PR's
  description stays general until the fix is released.
- The private repository holds no code, so the repository's checks, hooks and rulesets do not reach
  it.
