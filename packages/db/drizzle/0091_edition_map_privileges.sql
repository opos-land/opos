-- An edition's map (docs/specs/0021-edition-map.md): the venue's note, set with the venue.
grant update (venue_note) on editions to opos_app;
--> statement-breakpoint

-- The travel options and the spots: tenant tables under RLS, an edition's.
revoke all on edition_travel_options, edition_spots
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint

-- A travel option and a spot: their fields and their place change; neither moves to another
-- edition.
grant select, insert, delete on edition_travel_options, edition_spots to opos_app;
--> statement-breakpoint
grant update (kind, name, lines, walk_minutes, description, latitude, longitude, position)
  on edition_travel_options to opos_app;
--> statement-breakpoint
grant update (kind, name, description, opening_hours, latitude, longitude, position)
  on edition_spots to opos_app;
--> statement-breakpoint
alter table edition_travel_options enable row level security;
--> statement-breakpoint
alter table edition_travel_options force row level security;
--> statement-breakpoint
create policy tenant_isolation on edition_travel_options
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger edition_travel_options_set_updated_at
  before update on edition_travel_options
  for each row execute function public.set_updated_at();
--> statement-breakpoint
alter table edition_spots enable row level security;
--> statement-breakpoint
alter table edition_spots force row level security;
--> statement-breakpoint
create policy tenant_isolation on edition_spots
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger edition_spots_set_updated_at
  before update on edition_spots
  for each row execute function public.set_updated_at();
