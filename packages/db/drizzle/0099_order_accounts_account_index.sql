-- An account's orders across conventions (docs/specs/0025-account-orders-across-conventions.md)
-- are found by the account alone, across tenants, on the pool every tenant's public pages share.
CREATE INDEX "order_accounts_account_idx" ON "order_accounts" USING btree ("account_id");