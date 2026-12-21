-- The pending organizer invitations of a convention (docs/specs/0034-pending-invitations.md): two
-- tenant tables under RLS.
revoke all on invitations, invitation_editions
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint

-- An invitation is added and removed, never changed: sent again, it is a new row, so that no
-- pointer at a membership ever moves.
grant select, insert, delete on invitations to opos_app;
--> statement-breakpoint
-- The job that clears the invitations expired for long finds them across tenants, by nothing that
-- names the invited person.
grant select (id, tenant_id, valid_until) on invitations to opos_app_global;
--> statement-breakpoint
alter table invitations enable row level security;
--> statement-breakpoint
alter table invitations force row level security;
--> statement-breakpoint
create policy tenant_isolation on invitations
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint

-- An access goes by the cascade of its invitation or of its edition alone.
grant select, insert on invitation_editions to opos_app;
--> statement-breakpoint
alter table invitation_editions enable row level security;
--> statement-breakpoint
alter table invitation_editions force row level security;
--> statement-breakpoint
create policy tenant_isolation on invitation_editions
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
