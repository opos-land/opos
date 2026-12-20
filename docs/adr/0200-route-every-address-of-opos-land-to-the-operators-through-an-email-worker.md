# 0200. Route every address of `opos.land` to the operators through an Email Worker

- Status: Accepted
- Date: 2026-12-20

## Context

The zone `opos.land` received no mail. Its MX records named OVH's servers with no mailbox behind
them, yet three of its addresses are in use: the operators' address, where production's alerts,
Let's Encrypt and the error tracker write; the address the portal shows to conventions that want
to join; and the second channel of the security policy
([0166](0166-take-vulnerability-reports-through-githubs-private-reporting-and-a-mail-address.md)).
A message to any of them was lost.

The zone is at Cloudflare, and production's OpenTofu writes its records with a token that may edit
its DNS and nothing else
([0122](0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md)). Cloudflare's
Email Routing receives a zone's mail and forwards it to verified addresses, at no cost, and
OpenTofu can write all of it. A rule of Email Routing, the catch-all among them, forwards to one
address alone; a message reaches two only through a Worker that forwards it to each. The mail is
to reach two people, who are not to be named in the repository
([Issue 406](https://github.com/opos-land/opos/issues/406)).

## Decision

- Email Routing receives the mail of `opos.land`, written by production's `dns` unit. Its catch-all
  takes every address of the zone, those in use and any other, and hands each message to one Email
  Worker, which forwards it to every destination. No address has a rule of its own.
- The destinations are the operators' own addresses, entered into a secret of production's Secret
  Manager, never written into the repository. Each holder verifies theirs once, by the link of
  Cloudflare's mail.
- The Worker tries every destination and logs each it could not reach. Only when it reaches none
  does it fail, so that the sender's server is answered with a temporary error and tries again: a
  retry after a partial failure would send the message once more to the destinations that have it,
  on every attempt while the other cannot take it.
- The token may edit the zone's DNS, its Email Routing and its settings, and the destinations and
  Workers of its account, and nothing else. It now reaches the account beyond the zone.
- Email Routing writes and locks its own MX records and DKIM key, the zone's only records
  production's OpenTofu does not write; the unit's one SPF record names it beside Transactional
  Email. MX records of another provider stop the unit's plan until an operator deletes them.
- Cloudflare holds DNS, Email Routing and this one Worker, which answers mail alone: no hosting, no
  proxy.

This record supersedes 0122 in the scope of its token, in "Production's OpenTofu writes every
record in it" and in "Cloudflare holds DNS alone", and keeps every other decision of it.

## Alternatives

- **A catch-all that forwards to one address.** No Worker, but one shared mailbox or list outside
  OPOS would have to hand the mail on, and the code would not show who receives it.
- **A rule per address, each to one person.** No Worker, but no message would reach both, so one
  absence leaves an address unread.
- **A mailbox at a mail provider.** A new place to manage and pay for, for mail the operators read
  in their own mailboxes anyway.

## Consequences

- The Worker is code of the repository, with its unit test, under a tests-first area of its own.
- The first apply makes the destinations and sends their verification mails; until a holder
  follows the link, the mail reaches the other alone, and until either does, senders retry. An
  operator deletes the OVH MX records before it, and checks the zone's SPF after it, since Email
  Routing may rewrite that record when it starts.
- A destination lost for good, such as one deleted at Cloudflare, is seen only in the Worker's
  logs, while the other keeps receiving the mail.
- Removing the catch-all from the code leaves it in Cloudflare as last written; turning Email
  Routing off is refused by the plan, since it would delete its records.
- A message of more than 25 MiB is refused, and spam to made-up addresses reaches both operators,
  as does mail forged in the zone's name while its DMARC policy asks receivers to reject nothing.
