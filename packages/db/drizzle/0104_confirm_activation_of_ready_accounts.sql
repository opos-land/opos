-- An account that was ready to sell before the rule came counts as confirmed, from when it became
-- ready (docs/specs/0031-confirm-a-provider-accounts-activation.md, A7).
update payment_provider_accounts
set activation_confirmed_at = ready_at
where ready_at is not null and activation_confirmed_at is null;
