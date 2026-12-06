# 0146. Make a scanner the org's who gives it a new pairing code

- Status: Accepted
- Date: 2026-12-04

## Context

A scanner answers to the org who enabled it: it opens nothing once that org's access has ended or
that org no longer writes the tickets of its edition. Any org who writes those tickets may give a
scanner a new pairing code, which takes the scanner from the phone that held it and pairs the
phone that opens the code ([scanner](../specs/0007-scanner.md), D14). The scanner still answered
to the org who enabled it, not to the one who gave it the new code: once the latter left the team,
the phone in their hands went on reading codes until the scanner ended or someone revoked it.
The spec left to the domain owner whether a new code should make the scanner that org's.

This record is the team's proposal. The rule is a business rule of the tickets module: its domain
owner confirms it.

## Decision

- A new pairing code makes the scanner the org's who gave it. From then on it stops with that
  org's access, and the list of scanners names that org as the one who enabled it.
- A scanner is given a new code only while it stands, as before: revoked, ended, or with an org
  whose access has ended or who no longer writes its edition's tickets, it takes none.
- The application role updates the org a scanner answers to, which the scanner's constraints keep
  within its tenant. A trigger lets that org change only together with a new pairing code, which
  takes the scanner from its phone, and never once the org has left: the database itself keeps
  such a scanner stopped for good.

## Alternatives

- **Keep the scanner the enabling org's.** The phone answers to someone other than whoever holds
  it, and removing that person from the team leaves it working.
- **Refuse a new code to anyone but the enabling org and the heads.** A gate whose phone broke
  would wait for that one org.
- **Let a new code revive a scanner whose org has left.** It would make a scanner the phone forgot
  work again, against the lasting refusal of
  [0096](0096-pair-the-phone-that-opens-a-pairing-link-and-forget-a-scanner-only-on-a-lasting-refusal.md).

## Consequences

- An org removed from the team, or whose tickets access is lowered, stops every scanner it last
  gave a code, whoever enabled it.
- A head who gives a scanner a new code makes it a head's: it no longer stops with the access of
  the org who enabled it.
- The list of scanners no longer tells who first enabled a scanner, only who it answers to.

## Sources

- [Scanner](../specs/0007-scanner.md), D14 and the question left for the domain owner on a new
  pairing code.
