-- What an edition says of an age band (docs/specs/0026-age-band-messages-and-blocks.md): a tenant
-- table under RLS, one row a band set. The row is added and deleted, and its message and switch
-- change; the edition and the band it belongs to never do.
revoke all on edition_age_bands
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint
grant select, insert, delete on edition_age_bands to opos_app;
--> statement-breakpoint
grant update (blocked, message) on edition_age_bands to opos_app;
--> statement-breakpoint
alter table edition_age_bands enable row level security;
--> statement-breakpoint
alter table edition_age_bands force row level security;
--> statement-breakpoint
create policy tenant_isolation on edition_age_bands
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger edition_age_bands_set_updated_at
  before update on edition_age_bands
  for each row execute function public.set_updated_at();
--> statement-breakpoint

-- The senior age is set with the other two, and a ticket type allows the band like the others.
grant update (senior_from_age) on edition_shops to opos_app;
--> statement-breakpoint
grant update (allows_senior) on ticket_types to opos_app;
