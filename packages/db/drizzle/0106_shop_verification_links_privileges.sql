-- The verification link of an edition's shop (docs/specs/0031-shop-verification-link.md): a
-- tenant table, selected and inserted by the API, and changed in place only when a link ends.
revoke all on shop_verification_links from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint
grant select, insert on shop_verification_links to opos_app;
--> statement-breakpoint
grant update (ended_at) on shop_verification_links to opos_app;
--> statement-breakpoint
-- A link is looked up across tenants by the hash of its token, and the lookup answers its tenant
-- alone (docs/adr/0182-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md).
grant select (tenant_id, token_hash) on shop_verification_links to opos_app_global;
--> statement-breakpoint
alter table shop_verification_links enable row level security;
--> statement-breakpoint
alter table shop_verification_links force row level security;
--> statement-breakpoint
create policy tenant_isolation on shop_verification_links
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
