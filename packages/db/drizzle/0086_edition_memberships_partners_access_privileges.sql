-- Partners is a permission of the edition level (docs/specs/0018-edition-partners.md, R1), held
-- and granted as the others of edition_memberships are.

-- An org who manages the team grants it.
grant update (partners_access) on edition_memberships to opos_app;
--> statement-breakpoint

-- The memberships of an account are read across tenants, with every permission they hold.
grant select (partners_access) on edition_memberships to opos_app_global;
