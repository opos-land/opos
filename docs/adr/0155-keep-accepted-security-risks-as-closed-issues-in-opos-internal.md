# 0155. Keep accepted security risks as closed issues in opos-internal

- Status: Accepted
- Date: 2026-12-06

## Context

Security reviews and automated scans of the repository find weaknesses that the team decides not
to fix: a cost it will not pay, a trust it places in its own members and operators, a rule that is
not worth its upkeep at the platform's size. Such a decision lived only in the conversation that
made it, so the next review or scan reported the same weakness again, and someone checked it again
from the start. An automated scan cannot be told to skip it: by design it judges each finding on
the code alone, and leaves out what the repository's documents say is accepted or out of scope.

A list of accepted risks is a list of ways in. The repository is public, and
[0153](0153-keep-issues-about-unfixed-weaknesses-in-a-private-repository.md) keeps every
unfixed weakness out of its public text.

## Decision

- An accepted security risk is an issue of `opos-land/opos-internal`, labelled `security` and
  `wontfix` and closed as not planned. It names the finding (the review or the scan and its
  number), says why the risk is accepted, and says what would reopen it. A finding of the Claude
  Security scan carries its `claudeSecurityPluginFindingId`, which stays the same from scan to
  scan.
- A risk left for later rather than accepted stays an open issue, labelled `later`.
- Before a security finding is reported or checked again, its reporter searches the open issues of
  the private repository and those closed as `wontfix`. A finding an issue already holds is not
  reported again; one an accepted risk covers is reported only when what would reopen it has
  happened.
- [AGENTS.md](../../AGENTS.md), Issues, states the rule for every agent working in the repository.

## Alternatives

- **A document of accepted risks in the repository.** Read by every agent and reviewer, but public:
  the list of what is left open is what an attacker reads first.
- **A threat model for the scanner.** The scanner reads one when named, and it sets who is trusted,
  which settles some findings fairly; it does not hold the other reasons a risk is accepted, and it
  is public too.
- **Each person's own notes or an agent's memory.** Private, but seen by one person alone, and lost
  with their machine.

## Consequences

- A new scan still reports an accepted risk; checking it against the closed issues takes a search
  rather than a new investigation.
- An accepted risk is reopened by reopening its issue, which then holds the history of the
  decision.
- The decision to accept a risk is as visible as the private repository: to the organisation's
  members and to whom it is granted.
