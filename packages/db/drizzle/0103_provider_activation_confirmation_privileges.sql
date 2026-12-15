-- The confirmation that a provider activated an account (docs/specs/0031-confirm-a-provider-accounts-activation.md):
-- the one column of a provider account the API changes in place. The rest of the row is still
-- added and removed, never changed.
grant update (activation_confirmed_at) on payment_provider_accounts to opos_app;
