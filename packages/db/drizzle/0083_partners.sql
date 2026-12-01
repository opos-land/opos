CREATE TYPE "public"."partner_size" AS ENUM('large', 'medium', 'small');--> statement-breakpoint
CREATE TABLE "partner_logos" (
	"partner_id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	CONSTRAINT "partner_logos_file_unique" UNIQUE("file_id")
);
--> statement-breakpoint
CREATE TABLE "partner_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_sections_id_tenant_edition_unique" UNIQUE("id","tenant_id","edition_id"),
	CONSTRAINT "partner_sections_name" CHECK (char_length(btrim("partner_sections"."name")) between 1 and 80),
	CONSTRAINT "partner_sections_position" CHECK ("partner_sections"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"description" text,
	"size" "partner_size" DEFAULT 'medium' NOT NULL,
	"position" integer NOT NULL,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partners_id_tenant_edition_unique" UNIQUE("id","tenant_id","edition_id"),
	CONSTRAINT "partners_name" CHECK (char_length(btrim("partners"."name")) between 1 and 120),
	CONSTRAINT "partners_description" CHECK ("partners"."description" is null or (btrim("partners"."description") <> '' and char_length("partners"."description") <= 300)),
	CONSTRAINT "partners_url" CHECK ("partners"."url" is null or (btrim("partners"."url") <> '' and char_length("partners"."url") <= 2000)),
	CONSTRAINT "partners_position" CHECK ("partners"."position" >= 1)
);
--> statement-breakpoint
ALTER TABLE "partner_logos" ADD CONSTRAINT "partner_logos_partner_fk" FOREIGN KEY ("partner_id","tenant_id","edition_id") REFERENCES "public"."partners"("id","tenant_id","edition_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_logos" ADD CONSTRAINT "partner_logos_file_fk" FOREIGN KEY ("file_id","tenant_id","edition_id") REFERENCES "public"."uploaded_files"("id","tenant_id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_sections" ADD CONSTRAINT "partner_sections_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partners" ADD CONSTRAINT "partners_section_fk" FOREIGN KEY ("section_id","tenant_id","edition_id") REFERENCES "public"."partner_sections"("id","tenant_id","edition_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "partner_logos_tenant_edition_idx" ON "partner_logos" USING btree ("tenant_id","edition_id");--> statement-breakpoint
CREATE INDEX "partner_sections_tenant_edition_position_idx" ON "partner_sections" USING btree ("tenant_id","edition_id","position");--> statement-breakpoint
CREATE INDEX "partners_tenant_edition_section_position_idx" ON "partners" USING btree ("tenant_id","edition_id","section_id","position");