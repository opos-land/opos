-- The portal's top-level paths, beside a convention's page at /<convention>, and its former
-- prefix /conventions. The words come from RESERVED_TENANT_SLUGS in packages/db/src/schema/tenants.ts.
ALTER TABLE "tenants" DROP CONSTRAINT "tenants_slug_not_reserved";--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_slug_not_reserved" CHECK ("tenants"."slug" not in ('account', 'admin', 'api', 'assets', 'auth', 'conventions', 'for-organizers', 'forgot-password', 'healthz', 'invitation', 'login', 'order', 'panel', 'privacy', 'profiles', 'register', 'scanner', 'terms', 'www'));