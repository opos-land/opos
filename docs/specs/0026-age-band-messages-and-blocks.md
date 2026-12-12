# Age band messages and blocks

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0166](../adr/0166-add-a-fixed-senior-band-and-let-an-edition-block-a-band.md)

## Goal

A convention sets how each age band gets in, in its own words, and the shop follows it. For
example: a child under 13 enters free with no ticket and the shop sells it none; a teen brings the
guardian's consent; an adult buys as today; a senior from 65 may buy any ticket type that allows
the band, is offered the free one, and pays for merchandise as anyone. It refines the age bands of
[catalog](0003-catalog.md) (E1, T1) and checkout's C9
([checkout and orders](0004-checkout-and-orders.md)), in step 4 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)).

## Business rules

| #   | Rule                                                                                                                                                                                                                        | Source     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| A1  | An edition may set a third age, from which a ticket holder is a senior, above the age of an adult. Without it the edition has no senior band and every ticket holder from the adult age is adult.                           | new        |
| A2  | A senior has no guardian rule. A ticket type allows the senior band or not, like the other three.                                                                                                                           | new        |
| A3  | An edition may set a message for each age band, up to 1000 characters. Checkout shows it once the band is chosen, beside the guardian notices of C9 for a teen.                                                             | new        |
| A4  | An edition may block an age band: the shop sells no ticket to it, nor a free one. A blocked band needs a message.                                                                                                           | new        |
| A5  | No ticket type allows a blocked band: blocking a band some ticket types allow is refused naming them, and allowing a blocked band on a ticket type is refused.                                                              | new        |
| A6  | The shop shows the message of each blocked band, with the band's ages, above the ticket types.                                                                                                                              | new        |
| A7  | In checkout, a blocked band shows its message and the buyer cannot go on; the API refuses an order for it.                                                                                                                  | new        |
| A8  | When the band chosen is allowed by a ticket type on sale at no price and the ticket type chosen has a price, checkout offers the free one. The buyer switches to it, keeping what was entered (C17), or keeps the paid one. | new        |
| A9  | An order with a free ticket offers add-ons and merchandise and is paid for them as any order. A merch-only order asks no age band (C18), so a blocked band never stops it.                                                  | C18        |
| A10 | A manual order never takes a blocked band (M4).                                                                                                                                                                             | refines M4 |
| A11 | Setting the senior age, blocking or unblocking a band, or changing a message changes no order: an order keeps the band it was placed with.                                                                                  | new        |
| A12 | The senior band is counted on the dashboard, listed in the exports and shown by the scanner like the others.                                                                                                                | D1, E2, S1 |

## Shape

| Table               | Level   | Change                                                                                                                                 |
| ------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `edition_shops`     | edition | gains `senior_from_age`, optional, set only with the other two ages, above `adult_from_age`, at most 150                               |
| `edition_age_bands` | edition | new: `tenant_id`, `edition_id`, `band`, `blocked`, `message`; one row a band set; `blocked` needs a `message`; at most 1000 characters |
| `ticket_types`      | edition | gains `allows_senior`, its existing rows taking `allows_adult`; the check of one allowed band counts it                                |
| `age_band` (enum)   | —       | gains `senior`; `AGE_BANDS` of the contract with it, a breaking change of the contract                                                 |

| Route                                                    | Permission    | Change and errors                                                                                                     |
| -------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------- |
| `PATCH /editions/{editionId}/shop`                       | tickets=write | takes `seniorFromAge` and each band's `blocked` and `message`; `shop.age-band-allowed`, its `params` the ticket types |
| ticket type create and update                            | tickets=write | `catalog.age-band-blocked` for a blocked band                                                                         |
| `GET /public/tenants/{slug}/editions/{editionSlug}/shop` | public        | the senior age, and each band's `blocked` and `message`                                                               |
| placing an order, a manual order                         | as today      | `checkout.age-band-blocked`                                                                                           |

- Panel, the shop's ticket holders' data: the senior age, and for each band a message and a "Sell
  no ticket to this band" switch. The ticket type form shows a blocked band's checkbox disabled,
  saying it is blocked.
- Portal: the blocked bands' notices on the shop page. Checkout's first step shows the chosen
  band's message, in place of the rest of the step for a blocked band, and the free offer of A8,
  worked out from the public shop's prices with no new route.

## Tenant isolation and permissions

`edition_age_bands` is an edition table under the tenant policy, with the composite foreign key to
its edition and `tickets` permissions; the public shop reads it as it reads the edition's ages. No
cross-tenant read.

## Tests

- API: blocking a band a ticket type allows is refused naming it, and the reverse; a blocked band
  without a message is refused; an order or a manual order for a blocked band is refused; a senior
  is placed by age; a senior age not above the adult age is refused; orders keep their band across
  each change; another tenant's edition is refused.
- Contract, panel and portal units: the forms, the shop's notices, the band's message, the
  checkout stop.
- Portal units: the free offer of A8 shows only for a band a free ticket type on sale allows, and
  never on a free ticket type.
- e2e: an org blocks the child band with a message, sets the senior age at 65, and has a paid
  "Weekend" and a free "Senior" ticket type, both allowing seniors. A buyer sees the child notice on
  the shop and is stopped choosing "Child". Choosing "Senior" on "Weekend", the buyer is offered
  "Senior", switches, adds a T-shirt and pays for the T-shirt alone. Another buyer keeps "Weekend"
  and pays for it.

## Out of scope

Proof of age; a birth date; bands an edition names or adds beyond four; a message per ticket type.
