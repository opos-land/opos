# 0217. Separate speaker contact history from contact access

- Status: Proposed
- Date: 2027-01-01

## Context

An organiser may need to check which speaker contacts they opened after handing an
assignment to another coordinator. The head needs to investigate disclosures across
an edition and may delegate that work. A person handling a single application has no
reason to see every other organiser's activity. An investigator can check a disclosure
without knowing the speaker's address or phone number.

## Decision

In MVP 2 every active org can read their own retained contact access events in the
selected tenant and edition. The head and active orgs with an explicit edition history
grant can also read the whole edition's events. Only the head manages that grant.
Programme access, a coordinator assignment and permission to reveal contacts confer
no wider history access. The platform admin role alone grants no view.

History contains no contact values. Reading it grants no contact access. Organisers
cannot edit events. Revocation of an assignment or grant preserves earlier events.
A former member loses access to both views. The history's own retention policy applies.

## Alternatives

- Head-only access makes the head responsible for answering every personal enquiry.
- Delegating edition oversight alone still requires an intermediary for personal checks.
- Giving all contact readers the whole history exposes unrelated assignments and ties
  oversight to the ability to reveal private data.

## Consequences

[S1](../specs/0042-programme-people-and-cast.md#contacts-and-access-history) needs
independent authorisation for the history route and the contact reveal. The API limits
rows, counts and filters before returning a page. An investigator can work without a
contact grant. An organiser can lose all programme permissions and still check their
own activity while a member. F1 can narrow delegated oversight by block later.
Implementation awaits acceptance.
