-- The statistics of the admin application (docs/specs/0035-platform-statistics.md) count editions,
-- open shops, files and new accounts across tenants. opos_admin bypasses RLS, so these columns are
-- the limit: no name of an edition, nothing a shop is set up with, no name of a file, and nothing
-- of an order or of what a tenant sells
-- (docs/adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md).
grant select (created_at) on accounts to opos_admin;--> statement-breakpoint
grant select (id, tenant_id, starts_at, ends_at, is_published) on editions to opos_admin;--> statement-breakpoint
grant select (tenant_id, edition_id, opened_at) on edition_shops to opos_admin;--> statement-breakpoint
grant select (tenant_id, size) on uploaded_files to opos_admin;
