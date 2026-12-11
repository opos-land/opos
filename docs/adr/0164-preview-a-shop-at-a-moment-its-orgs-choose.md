# 0164. Preview a shop at a moment its orgs choose

- Status: Accepted
- Date: 2026-12-10

## Context

The orgs of an edition see its shop in the portal before it opens
([0136](0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)), with the offer as
the open shop would make it ([spec 0022](../specs/0022-organizers-preview-an-edition-and-its-shop.md),
S1). That offer was made at the moment it was read. Before sales start, which is when the preview
matters most, it showed little: a ticket type whose sale window had not started was left out
unless set to show outside it, one that showed had no price, and the checkout, which takes only a
ticket type on sale, could not be walked. The orgs could not check what buyers would meet once
sales start, nor the prices of a later tier.

The offer of a shop changes only at a few moments: when a ticket type's sale window or one of its
price tiers starts or ends, and at the pre-order deadline of the merchandise. Between two of them
it stays as it is.

## Decision

- The preview shows the shop as the open shop would offer it at a moment its org chooses: the
  ticket types with their states and prices, and the merchandise, as they stand then. What has
  been sold counts as it stands now.
- The org chooses among the moments the offer changes at: now, and each coming start and end of a
  sale window or a price tier of a ticket type that is not hidden, and the pre-order deadline.
- Without a choice the preview shows the first of those moments at which a ticket type is on sale:
  now, while one is. A moment chosen that has passed since, as now is a while after it was chosen,
  is shown as now.
- The checkout of the preview is priced at the same moment, and still orders nothing. A shop in
  test mode is ordered from now, with no other moment, as are the orders of an open shop.
- The edition's dashboard in the panel leads to the shop in the portal, for an org with tickets
  read access, beside the edition's page.

The domain owner of tickets decided it
([#285](https://github.com/opos-land/opos/issues/285)).

## Alternatives

- **Every ticket type that is not hidden, with the price it sells at next.** One view with all of
  them, but a state the shop is never in: prices of tiers that never meet, and ticket types on sale
  beside ones whose window has ended.
- **Any moment, entered in a date field.** It shows nothing the moments the offer changes at do
  not, and asks the org for a date and an hour where a list of those moments says which ones
  matter.
- **The offer as it stands now, as before.** Before sales start it has nothing to walk.

## Consequences

- The preview route takes the moment and answers with it and with the moments the offer changes
  at; the public routes and the checkout's routes stay as they are, and no route prices a cart at
  any moment but now.
- The moment travels in the address of the shop and of its checkout, so that the checkout an org
  walks is priced at the moment it was chosen at.
- An add-on has no moment of its own: it shows as it stands now, at every moment.
