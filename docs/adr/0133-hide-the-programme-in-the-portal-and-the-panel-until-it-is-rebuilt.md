# 0133. Hide the programme in the portal and the panel until it is rebuilt

- Status: Accepted
- Date: 2026-12-02

## Context

The programme was built before it had a domain owner: programme items, speakers, likes, a personal
schedule, in the API, the database, the portal and the panel. It is to be rebuilt from scratch from
its owner's rules, a month after production first goes out, and production goes out first without
it. What production shows of the programme meanwhile would be what the rebuilt one replaces.

## Decision

- The portal and the panel show nothing of the programme: no programme page, no programme item, no
  like, no personal schedule, no part of the home page or of an edition's page about it, and no
  entry of it in the edition's menu. An edition's page holds no place for its guests or for the
  calls to take part either: both come with the programme.
- The panel neither shows nor grants the programme level of an edition's access. An invitation
  grants none of it, saving an org's access keeps the level the org holds, and that level alone
  opens no edition.
- The API, the database and the programme level of an edition's access stay as they are, until
  the rebuilt programme replaces them.
- The programme becomes a module waiting for its domain owner, as the reviews and the attendee
  registrations are.

## Alternatives

- **Remove the programme everywhere, its tables with it.** A wider change with the same outcome
  for anyone using production, that drops data and a permission the rebuilt programme may shape
  differently anyway; the rebuild removes what it replaces.
- **A switch in the code that hides the programme.** Keeps every screen of a programme that will
  not return as it is, with its tests and messages, for a month.

## Consequences

- The API answers the programme's routes with no screen calling them; their data stays, and an
  account's deletion and a tenant's deletion still take it.
- An org whose only access to an edition is the programme sees no edition in the panel.
- The checklist for adding a feature takes the discount codes as its reference slice.
- The rebuilt programme starts from its spec, accepted by its domain owner, and decides what of
  the programme's API, tables and permission level it keeps.
