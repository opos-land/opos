# Pending invitations

- Status: Implemented
- Domain owner: the team, as the owner of the core ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0202](../adr/0202-keep-a-pending-invitation-in-the-database.md)

## Goal

An organizer invitation exists only in the link its email carries, so nobody can see who was
invited and has not joined, send the link again, or take back an invitation sent to a wrong
address or with too much access. The only way to stop one is to take the sender's own access away.

This spec keeps a pending invitation in the database, lists it to the convention's team and in the
edition it opens, and lets an org send it again or withdraw it. It changes the invitations of
[PRODUCT.md 5.3](../PRODUCT.md#53-organizer-invitations) and serves step 6 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)).

## Business rules

What this table does not name stays as it is: who may invite and with what access, the 7 days, the
one use, the confirmed email address, and a confirmed account joining at once.

| #   | Rule                                                                                                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | An invitation sent to an address without a confirmed account is kept until it is accepted, withdrawn or cleared (I8): the address, the access it grants on both levels, its sender, when it was sent and until when it is valid.                                                                                                                      |
| I2  | Whoever reads the convention's team, a head or an org with settings read access, reads its invitations.                                                                                                                                                                                                                                               |
| I3  | An invitation is pending, expired once its 7 days or the access it grants have ended, or without effect while its sender may no longer send it. The list tells which.                                                                                                                                                                                 |
| I4  | A convention has one invitation for an address. Inviting an address whose invitation is pending is refused and points to the list; one that is expired or without effect is replaced by the new one.                                                                                                                                                  |
| I5  | An org with settings write access withdraws an invitation, whoever sent it; only a head withdraws an invitation of a head. Its link stops working at once, and no email tells the invited person. Nor does an org end a head's that is pending by adding its address, once it has a confirmed account, with another access: that is refused as in I4. |
| I6  | An org who could send an invitation now with the same access sends it again, pending or not. They become its sender, it is valid 7 days from then, only the newest link works, and it counts to the 20 an hour. Access that has ended is not sent again.                                                                                              |
| I7  | Removing its sender from the team, or the sender deleting the account, removes the invitation; the removal's modal says so. An edition deleted leaves the invitation without its access there.                                                                                                                                                        |
| I8  | An invitation is deleted once accepted, once withdrawn, once its address joins the team another way, and 30 days after it expired.                                                                                                                                                                                                                    |
| I9  | A link sent before this feature works until its own 7 days end; its invitation is not listed and cannot be withdrawn. An org's such link joins no one while a head's invitation to its address is pending (I5).                                                                                                                                       |

## Shape

### Tables

| Table                 | Level  | Holds                                                                                                                                                                                                    |
| --------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invitations`         | tenant | new: the address in lowercase, the role, the three convention-level permissions, the end of the access, the sender's membership and until when the invitation is valid; an address is unique in a tenant |
| `invitation_editions` | tenant | new: the edition-level permissions of an invitation in one edition, one row an edition                                                                                                                   |

Both rows are inserted and deleted, never updated: sending again deletes the invitation and
inserts a new one, so that no pointer to a membership ever changes. The sender's membership, the
invitation and the edition are composite foreign keys within the tenant that cascade (I7).

`accepted_invitations` stays as it is and records the identifier of an accepted invitation, so its
link still answers that it was used.

### The link

The link stays a token signed with `INVITE_SECRET`, after the hash, and now carries only the tenant
and the invitation's identifier: the row says what it grants and to whom. Opening it needs no
cross-tenant read. A token that carries the whole grant is one sent before the feature, and takes
the present path (I9); that path is removed in a change of its own, no sooner than 7 days after the
release.

### Routes

| Route                                                     | Needs          | Answers                                                                                                                                                                   |
| --------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /tenants/current/invitations`                        | settings=read  | the invitations, newest first: address, role, permissions on both levels, end of the access, sender, when sent, valid until, and the state of I3                          |
| `POST /tenants/current/invitations/{invitationId}/resend` | settings=write | the new invitation; `403` as for an invitation the org may not send, `410` `invitation.expired` when the access it grants has ended, `429` past the limit                 |
| `DELETE /tenants/current/invitations/{invitationId}`      | settings=write | nothing; `403` `member.head-only` for a head's invitation withdrawn by an org                                                                                             |
| `POST /tenants/current/members`                           | settings=write | as today, and `409` `invitation.pending`, new, for an address whose invitation is pending                                                                                 |
| `POST /invitations/preview`, `POST /invitations/accept`   | as today       | as today; `410` `invitation.revoked` also for an invitation withdrawn, sent again or cleared, whose message points to the newest email and to the convention's organizers |

Accepting locks the invitation's row, so of a withdrawal and an acceptance at the same moment one
succeeds.

### Clearing

A job of the API, in the manner of the sweep of files, finds the invitations expired for 30 days
and deletes each in its tenant's transaction. A suspended convention's are cleared once it is
resumed, or go with it.

### Screens

- **Team:** a section "Invitations" under the members, for whoever reads the team, shown while there
  is one. A table: address with the sender under it, role, the three permissions, valid until, and the
  state. A row
  has no page of its own, since an invitation is never changed; it holds "Send again" and
  "Withdraw", each only where the org may press it. "Withdraw" asks first in a modal.
- **Access to an edition:** a section "Invited" under the organizers, read only: the invitations that
  open this edition, a head's among them, with the permissions here, valid until and the state, and
  a link to the team.
- **Invite to the team:** after sending, the notification stays as it is, and the list holds the
  invitation. The refusal of I4 is a warning notification.
- **Removing a member:** the modal says that the invitations they sent go with them.
- **Portal, the privacy policy:** the sentence that an invitation stores nothing until accepted
  gives way to what is kept and until when (I1, I8).

Every message is a Lingui macro with its `pl` translation in the same commit.

### Seed

The demo convention gets a pending invitation of an org with access to one edition, and an expired
one.

## Tenant isolation and permissions

- Both tables are under forced RLS with `tenant_isolation`; `opos_app` selects and inserts in both,
  and deletes from `invitations` alone: its editions go by the cascade.
- One cross-tenant query more: the job of I8 reads the identifiers and tenants of the invitations
  expired for 30 days, of tenants not suspended. Its bound is the API's own job, and its columns
  join `globalReads`; the address is not among them.
- The write routes run under the tenant's write lock, and sending again passes anti-escalation as
  sending does, on the locked membership of the org who sends.
- The invited address is personal data of a person without an account: only the team's readers see
  it.

## Tests

Integration, in `packages/db/test` and `apps/api/test`:

- Both tables in the RLS suite, and a sender, an invitation and an edition of another tenant refused.
- The three new routes in the permission matrix; another tenant's invitation is `404`.
- The list shows an invitation with its access and sender, and each state of I3, a demoted sender's
  among them (I1–I3).
- An address invited twice is refused while pending, and replaced once expired or without effect
  (I4).
- An org withdraws another org's invitation and not a head's; the link then answers
  `invitation.revoked`. An org who adds the address of a head's pending invitation is refused (I5).
- Sending again: the old link is refused and the new one joins the team with the same access; an org
  who holds less than the invitation grants is refused; the limit counts it (I6).
- Removing the sender removes the invitation; deleting an edition leaves the rest of its access (I7).
- Accepting deletes the invitation and its address, and the link then answers `invitation.used`; an
  address that joins at once loses its invitation; the job deletes at 30 days and not before (I8).
- A withdrawal and an acceptance at the same moment: one succeeds.
- A token sent before the feature is previewed and accepted; an org's is refused while a head's
  invitation to its address is pending (I9).

Panel: the sections, their states, the actions by permission, the modal and the notifications.

e2e: a head invites an address, sees it on the team and in the edition, sends it again, and
withdraws it; the invited person's page then says that the invitation is no longer valid. The
scenario of an invitee who joins ends with the list empty.

## Out of scope

- Changing the access of a pending invitation: it is withdrawn and sent anew.
- A history of accepted and withdrawn invitations.
- An email to the invited person when an invitation is withdrawn, and a reminder before it expires.
- Inviting from an edition's page, and reading invitations without settings read access.
