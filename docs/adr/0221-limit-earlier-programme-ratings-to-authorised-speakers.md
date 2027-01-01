# 0221. Limit earlier programme ratings to authorised speakers

- Status: Proposed
- Date: 2027-01-01

## Context

The cast can change after an attendee rates an occurrence. A manual speaker
may link an account later. A person removed from the cast may still hold a
link to a private view. An author correcting a score needs to know who will
see the correction.

## Decision

At first save grant access only to the current linked appearances of this
occurrence. With no linked speaker, the author alone can read the rating.
Show that audience before saving. Keep the score and its audience separate.

A speaker loses access immediately on removal or loss of the link. A new
or replacement association receives no earlier rating automatically. Only the
author may deliberately add current recipients during the rating window.
Organisers cannot extend it for them. A score edit preserves the audience.
Each new rating starts from its own current cast.

## Alternatives

- Recomputing recipients solely from the current cast silently shares old scores.
- Expanding access on a score edit gives that action a second, unexpected effect.
- Permanently freezing the original audience prevents an author from sharing
  with a speaker who links later.
- Redirecting feedback to organisers when the cast is unlinked gives an unrelated
  role access to private feedback.

## Consequences

[S5](../specs/0046-private-programme-ratings.md#changes-to-the-cast) must store
grants for the specific association and check them against live access before
every read. Removal invalidates current views. Sharing requires separate confirmation
and a current cast revision. F5 linking and F9 comments cannot bypass this rule.
Score access grants no comment access. Implementation awaits acceptance.
