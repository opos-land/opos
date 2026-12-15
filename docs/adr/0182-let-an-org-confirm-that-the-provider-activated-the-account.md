# 0182. Let an org confirm that the provider activated the account

- Status: Accepted
- Date: 2026-12-15

## Context

An account is ready to sell once its credentials passed the provider's check and the conditions
its provider's module sets hold ([spec 0002](../specs/0002-shop-setup.md), P4), and a shop opens
only with a ready account (O2).

Przelewy24 hands a merchant its API keys and a sandbox right after registration. It activates the
account only after it has verified the shop's website, and until then refuses every transaction
as one of an account that is not active. OPOS checks the credentials by reading the account's
payment methods; Przelewy24's documentation says nothing of what that read answers an account
not yet activated, and it may answer as it does for an active one. A convention could then open a
shop in which every payment fails.

## Decision

- A provider's module says whether an account needs an org's confirmation that the provider
  activated it. Przelewy24's asks it of an account that is not a sandbox.
- An org with shop write access gives the confirmation in the convention's shop settings, and
  until it is given the account is not ready to sell. Taking it back is refused while a shop is
  open.
- The confirmation is kept beside the account, not in its sealed credentials. Credentials of the
  same account given again keep it; those of another account drop it.
- Accounts ready before the rule count as confirmed.

The domain owner of tickets decided it
([spec 0031](../specs/0031-confirm-a-provider-accounts-activation.md)).

## Alternatives

- **Ask the provider.** No read of Przelewy24's API is documented to tell an activated account,
  and registering a transaction to see whether it is refused would make one on an account that is
  active.
- **Keep the confirmation in the sealed credentials, as the answer about the abandoned-payment
  email is.** The provider activates the account days after it is connected: the org would have
  to type every key again to tick one box.
- **A condition of opening of its own, beside the provider account.** Each condition of opening
  is one any shop needs; this one only some providers' accounts need, so it belongs to the
  account's readiness, which the module already shapes.

## Consequences

- The confirmation is the org's word, not a fact OPOS checks: an org that confirms too early
  opens a shop whose payments fail, as before.
- `payment_provider_accounts` gains one column that `opos_app` updates; the rest of its row is
  still added and removed.
- A provider added later says in its module whether it asks the confirmation.
- [PRODUCT.md](../PRODUCT.md), the tickets module, and [ARCHITECTURE.md](../ARCHITECTURE.md),
  "The shop's setup", state the rule.
