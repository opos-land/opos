-- An account's orders across conventions (docs/specs/0025-account-orders-across-conventions.md):
-- the editions that hold an order attached to the session's account are found across tenants,
-- bound by that account. Of an attachment the cross-tenant role reads the account, the tenant, the
-- edition and when it was made, and nothing of the order itself: each convention's orders are
-- read in its own tenant's transaction (docs/ARCHITECTURE.md, Tenant isolation).
grant select (account_id, tenant_id, edition_id, created_at) on order_accounts to opos_app_global;
