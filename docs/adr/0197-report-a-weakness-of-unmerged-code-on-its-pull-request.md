# 0197. Report a weakness of unmerged code on its pull request

- Status: Accepted
- Date: 2026-12-20

## Context

Weaknesses go into the private repository while they are not fixed
([0153](0153-keep-issues-about-unfixed-weaknesses-in-a-private-repository.md)), so that the public
tracker never points at an open hole. A review of a pull request finds weaknesses too, in code that
is not merged: nothing runs it, no environment deploys it, and its diff is already public. Filed as
internal issues, such findings were cut off from the lines they are about, outlived the pull request
that fixed them, and were named with `Closes` by the very change that brought them.

## Decision

- A weakness in the code a pull request adds or changes, found before it merges, is reported on
  that pull request as a review comment on the lines it is about, not as an internal issue.
- The pull request does not merge while such a comment is unresolved: its branch fixes it, or the
  team accepts the risk, which then becomes an internal issue as any accepted risk does
  ([0155](0155-keep-accepted-security-risks-as-closed-issues-in-opos-internal.md)).
- A weakness in code already merged into `develop` or `main`, or in an environment's
  infrastructure, goes into an internal issue as before, even when a review of a pull request
  finds it.

## Alternatives

- **An internal issue for every finding.** Keeps one place for all weaknesses, but hides nothing a
  public diff does not already show, and splits a review across two trackers.
- **A private draft advisory per pull request.** Private, but one per finding and outside the
  review, for code that runs nowhere.

## Consequences

- The discussion of a finding stays beside its code and closes with the review; the internal
  tracker holds only what can still be attacked.
- A finding on a pull request is public from the moment it is written, so the rule holds only while
  the code is unmerged: a pull request that would merge past an unresolved finding waits instead.
