# 0198. Keep a pending invitation in the database

- Status: Accepted
- Date: 2026-12-21

## Context

An organizer invitation to an email address without a confirmed account was a signed token in the
link of its email, and nothing else: the token carried the address and the whole access it granted.
OPOS stored nothing about a person who had not accepted, and only the identifier of an accepted
invitation, so that its link worked once.

So nobody could see who was invited and had not joined, send a lost email again, or take back an
invitation sent to a wrong address or with too much access. The only way to stop one was to take the
sender's own access away.

## Decision

A pending invitation is a row of its convention
([pending invitations](../specs/0034-pending-invitations.md)):

- Two tenant tables under row security hold it: the address, the access it grants on both levels,
  its sender's membership and until when it is valid. An address has one in a convention.
- The link stays a signed token, and carries only the tenant and the invitation's identifier. What
  it grants is read from the row in the tenant's transaction, so opening a link takes no read across
  tenants.
- The row is inserted and deleted, never updated. Sending again deletes it and inserts a new one,
  which is what stops the older link.
- It goes once accepted or withdrawn, once its address joins another way, with its sender's
  membership, and 30 days after it expired, by a daily job of the API.
- A token of the old form, with the access in it, works until its own 7 days end.

## Alternatives

- **Keeping the link alone, and a list of the identifiers withdrawn.** It stores no address, but
  there is still no list to withdraw from, and nothing to send again.
- **The whole access in the token beside the row.** The two could disagree, and the token would let
  the invited person read what the row alone should say.
- **A random token kept by its hash**, as an order link has. The convention is not known before the
  token is found, so each opening would be one more read across tenants. The signed token names its
  tenant.
- **A membership with a pending state.** Every permission check, the last head's rule and every list
  of members would have to leave it out, and one that forgot would grant access nobody accepted.
- **Updating the row when the invitation is sent again.** The application's role would need the
  right to change the pointer to the sender's membership, which it has on no table.
- **Keeping accepted and withdrawn invitations as a history.** It would keep the address of a person
  who never joined, for no use a convention asked for.

## Consequences

- OPOS keeps the email address of a person who has no account and did not ask for one. The privacy
  policy says so and for how long. Only the readers of the convention's team and whoever opens the
  link see it, and no read across tenants returns it. A suspended convention's invitations stay
  until it is restored or deleted.
- The clearing job is one more query across tenants: identifiers alone.
- Removing a member stops the invitations they sent, and the modal of the removal says so.
- Accepting, withdrawing, sending again, adding the address to the team and removing the sender meet
  on the same rows. Whatever locks both the sender's membership and the invitation locks the
  membership first, and whatever ends an invitation by a new membership deletes the invitation
  first.
- The path of the old tokens is removed in a change of its own, no sooner than 7 days after the
  release that brings this one to production.
