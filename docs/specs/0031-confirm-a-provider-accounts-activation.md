# Confirm a provider account's activation

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0182](../adr/0182-let-an-org-confirm-that-the-provider-activated-the-account.md);
  the domain owner of tickets accepted this spec and that record on 2026-12-15

## Goal

Przelewy24 hands a merchant its API keys and a sandbox right after registration, before it has
verified the shop and activated the account. Until it activates the account, every transaction is
refused. The check OPOS makes when an account is connected does not tell an activated account from
one that is not, so a convention could open a shop whose every payment fails.

The org who handles the convention's provider account confirms, once Przelewy24 has verified the
shop and activated the account, that it has. Opening a shop needs that confirmation. It serves
step 3 of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)), and changes
the readiness of an account ([shop setup](0002-shop-setup.md), P4) and with it opening a shop
(O2).

## Business rules

| #   | Rule                                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | A provider's module says whether an account needs an org's confirmation that the provider activated it. Przelewy24's asks it of an account that is not a sandbox; the fake provider's asks it of none, and neither does a test account.                                                                                                   |
| A2  | An org with shop write access confirms, in the convention's shop settings, that the provider verified the shop's address and activated the account, and takes the confirmation back. It names the account the org saw by its version, which every replacement changes, and a confirmation of an account connected again since is refused. |
| A3  | An account that needs the confirmation is not ready to sell until it is given (P4): the account's screen names it among what the account misses, and opening a shop is refused with the provider account missing (O2).                                                                                                                    |
| A4  | Taking the confirmation back is refused while a shop of the convention is open, as any write that would take a condition of O2 away from an open shop is.                                                                                                                                                                                 |
| A5  | Credentials given again keep the confirmation while they are of the same account at the provider, and drop it when they are of another. Disconnecting the account drops it with the account.                                                                                                                                              |
| A6  | The account's screen shows when the confirmation was given.                                                                                                                                                                                                                                                                               |
| A7  | An account that was ready before this rule came counts as confirmed.                                                                                                                                                                                                                                                                      |

## Shape

### Tables

`payment_provider_accounts` gains when the account was confirmed as activated. An account whose
module asks no confirmation is stored as confirmed when it is connected; one that needs it is
stored empty, or with the confirmation of the account it replaces when that is the same account
(A5). `opos_app` updates that column alone; the rest of the row is still added and removed,
never changed. The migration fills it, for an account ready before it, with when it became ready
(A7).

The readiness an account was given when it was connected stays what it is, the check of its
credentials and the conditions they carry. An account is ready to sell once it has that
readiness and the confirmation, so every place that reads readiness without the credentials
reads both columns.

### Routes

| Route                                   | Needs       | Answers                                                                                                                                                                            |
| --------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUT /shop/provider-account/activation` | shop>=write | gives or takes back the confirmation of the live account the body names by its version; refused with no account, for one connected again since, and for one whose module asks none |

The provider account's answer gains whether the account needs the confirmation and when it was
given. The missing confirmation is one of the codes the account's answer lists as missing.

### Screens

The panel's shop settings, in the live provider account's section: a checkbox "Przelewy24 has
verified this shop's address and activated the account", with when it was ticked, for an account
that needs it. Ticking and unticking it is undone on the same screen and asks nothing.

Every message is a Lingui macro with its `pl` translation in the same commit.

### Seed

No change: the demo convention's account is the fake provider's, which needs no confirmation.

## Tenant isolation and permissions

- No new table and no cross-tenant read. The confirmation is a column of a tenant table under
  RLS, written behind `shop` write access under the tenant's write lock, as the account is.
- Readiness is read where it is read today: the account's screen, the conditions of opening and
  the shop's offer.

## Tests

Integration, in `apps/api/test`:

- The route against the permission matrix of the shop settings.
- A Przelewy24 account that is not a sandbox is not ready until confirmed, names the missing
  confirmation, and a shop does not open; once confirmed it is ready and the shop opens.
- A sandbox account and the fake provider's are ready with no confirmation, and the route
  refuses to confirm them.
- Taking the confirmation back is refused while a shop is open.
- Credentials given again for the same account keep the confirmation; for another account they
  drop it, and while a shop is open they are refused as credentials that leave the account not
  ready (P8).
- The migration counts an account ready before it as confirmed.

Unit and screen tests in the panel: the checkbox for an account that needs it and not for one
that does not, its date, and the missing confirmation named.

## Out of scope

- Asking the provider whether it activated the account: neither its API nor its documentation
  tells.
- A provider other than Przelewy24 and the fake one: its module says whether it asks the
  confirmation when it is added.
