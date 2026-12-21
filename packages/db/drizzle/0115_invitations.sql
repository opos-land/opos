CREATE TABLE "invitation_editions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"invitation_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"program_access" "permission_level" DEFAULT 'none' NOT NULL,
	"website_content_access" "permission_level" DEFAULT 'none' NOT NULL,
	"edition_page_access" "permission_level" DEFAULT 'none' NOT NULL,
	"tickets_access" "permission_level" DEFAULT 'none' NOT NULL,
	CONSTRAINT "invitation_editions_invitation_edition_unique" UNIQUE("invitation_id","edition_id")
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "tenant_role" NOT NULL,
	"settings_access" "permission_level" DEFAULT 'none' NOT NULL,
	"branding_access" "permission_level" DEFAULT 'none' NOT NULL,
	"shop_config_access" "permission_level" DEFAULT 'none' NOT NULL,
	"expires_at" timestamp with time zone,
	"sent_by_membership_id" uuid NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_tenant_email_unique" UNIQUE("tenant_id","email"),
	CONSTRAINT "invitations_id_tenant_unique" UNIQUE("id","tenant_id"),
	CONSTRAINT "invitations_email_lowercase" CHECK ("invitations"."email" = lower("invitations"."email")),
	CONSTRAINT "invitations_head_never_expires" CHECK ("invitations"."role" = 'org' or "invitations"."expires_at" is null),
	CONSTRAINT "invitations_head_holds_no_levels" CHECK ("invitations"."role" = 'org' or ("invitations"."settings_access" = 'none' and "invitations"."branding_access" = 'none' and "invitations"."shop_config_access" = 'none'))
);
--> statement-breakpoint
ALTER TABLE "invitation_editions" ADD CONSTRAINT "invitation_editions_invitation_fk" FOREIGN KEY ("invitation_id","tenant_id") REFERENCES "public"."invitations"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation_editions" ADD CONSTRAINT "invitation_editions_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_sent_by_fk" FOREIGN KEY ("sent_by_membership_id","tenant_id") REFERENCES "public"."tenant_memberships"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitation_editions_tenant_edition_idx" ON "invitation_editions" USING btree ("tenant_id","edition_id");--> statement-breakpoint
CREATE INDEX "invitations_sent_by_idx" ON "invitations" USING btree ("sent_by_membership_id");