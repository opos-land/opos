-- The previews of shared links (docs/specs/0024-link-previews.md): the pictures of the
-- convention's page and of an edition's page and its shop, tenant tables under RLS, and the
-- description of each page.
revoke all on tenant_link_preview_images, edition_link_preview_images
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint

-- A picture is put by adding a row and taken away by deleting it: no role updates one, so neither
-- table has an updated_at trigger.
grant select, insert, delete on tenant_link_preview_images, edition_link_preview_images to opos_app;
--> statement-breakpoint
alter table tenant_link_preview_images enable row level security;
--> statement-breakpoint
alter table tenant_link_preview_images force row level security;
--> statement-breakpoint
create policy tenant_isolation on tenant_link_preview_images
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
alter table edition_link_preview_images enable row level security;
--> statement-breakpoint
alter table edition_link_preview_images force row level security;
--> statement-breakpoint
create policy tenant_isolation on edition_link_preview_images
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint

-- The sweep, the API's own job, tells a picture's file from one nothing points at.
grant select (file_id) on tenant_link_preview_images, edition_link_preview_images
  to opos_app_global;
--> statement-breakpoint

-- The key to the file has no cascade and is checked when the transaction ends, as that of a
-- partner's logo is: an edition goes with its pictures and their files along two paths at once,
-- and a key checked at once would refuse the edition's own deletion. Checked at the end, it
-- refuses only a file a picture still points at.
alter table edition_link_preview_images
  alter constraint edition_link_preview_images_file_fk deferrable initially deferred;
--> statement-breakpoint

-- The description of each page is written and cleared by its orgs.
grant update (link_preview_description) on tenants, editions, edition_shops to opos_app;
