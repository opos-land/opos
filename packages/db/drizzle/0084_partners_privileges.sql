-- An edition's partners (docs/specs/0018-edition-partners.md): three tenant tables under RLS,
-- each an edition's.
revoke all on partner_sections, partners, partner_logos
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint

-- A section: its name and its place change; it never moves to another edition.
grant select, insert, delete on partner_sections to opos_app;
--> statement-breakpoint
grant update (name, position) on partner_sections to opos_app;
--> statement-breakpoint
alter table partner_sections enable row level security;
--> statement-breakpoint
alter table partner_sections force row level security;
--> statement-breakpoint
create policy tenant_isolation on partner_sections
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger partner_sections_set_updated_at
  before update on partner_sections
  for each row execute function public.set_updated_at();
--> statement-breakpoint

-- A partner: what it says, its size, its place and whether it is hidden change. Its section is a
-- pointer no role updates: a partner moves to another section by being deleted and added again.
grant select, insert, delete on partners to opos_app;
--> statement-breakpoint
grant update (name, url, description, size, position, hidden_at) on partners to opos_app;
--> statement-breakpoint
alter table partners enable row level security;
--> statement-breakpoint
alter table partners force row level security;
--> statement-breakpoint
create policy tenant_isolation on partners
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger partners_set_updated_at
  before update on partners
  for each row execute function public.set_updated_at();
--> statement-breakpoint

-- A logo is put by adding a row and taken away by deleting it: no role updates one.
grant select, insert, delete on partner_logos to opos_app;
--> statement-breakpoint
alter table partner_logos enable row level security;
--> statement-breakpoint
alter table partner_logos force row level security;
--> statement-breakpoint
create policy tenant_isolation on partner_logos
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint

-- The sweep, the API's own job, tells a logo's file from one nothing points at.
grant select (file_id) on partner_logos to opos_app_global;
--> statement-breakpoint

-- The key to the file has no cascade and is checked when the transaction ends, as that of an
-- add-on's picture is: an edition goes with its sections, their partners, their logos and their
-- files along several paths at once, and a key checked at once would refuse the edition's own
-- deletion. Checked at the end, it refuses only a file a logo still points at.
alter table partner_logos
  alter constraint partner_logos_file_fk deferrable initially deferred;
