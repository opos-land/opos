CREATE TABLE "shop_verification_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "shop_verification_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "tenants" DROP CONSTRAINT "tenants_slug_not_reserved";--> statement-breakpoint
ALTER TABLE "shop_verification_links" ADD CONSTRAINT "shop_verification_links_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_verification_links_tenant_edition_idx" ON "shop_verification_links" USING btree ("tenant_id","edition_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_verification_links_open_unique" ON "shop_verification_links" USING btree ("edition_id") WHERE "shop_verification_links"."ended_at" is null;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_slug_not_reserved" CHECK ("tenants"."slug" not in ('account', 'admin', 'api', 'assets', 'auth', 'conventions', 'for-organizers', 'forgot-password', 'healthz', 'invitation', 'login', 'order', 'panel', 'privacy', 'profiles', 'register', 'scanner', 'terms', 'verify', 'www'));