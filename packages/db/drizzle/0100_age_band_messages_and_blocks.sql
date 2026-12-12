ALTER TYPE "public"."age_band" ADD VALUE 'senior';--> statement-breakpoint
CREATE TABLE "edition_age_bands" (
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"band" "age_band" NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edition_age_bands_pkey" PRIMARY KEY("edition_id","band"),
	CONSTRAINT "edition_age_bands_message" CHECK (char_length(btrim("edition_age_bands"."message")) between 1 and 1000),
	CONSTRAINT "edition_age_bands_blocked_message" CHECK (not "edition_age_bands"."blocked" or "edition_age_bands"."message" is not null)
);
--> statement-breakpoint
ALTER TABLE "edition_shops" DROP CONSTRAINT "edition_shops_age_bands";--> statement-breakpoint
ALTER TABLE "ticket_types" DROP CONSTRAINT "ticket_types_age_bands";--> statement-breakpoint
ALTER TABLE "edition_shops" ADD COLUMN "senior_from_age" integer;--> statement-breakpoint
ALTER TABLE "ticket_types" ADD COLUMN "allows_senior" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "edition_age_bands" ADD CONSTRAINT "edition_age_bands_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "edition_age_bands_tenant_idx" ON "edition_age_bands" USING btree ("tenant_id");--> statement-breakpoint
ALTER TABLE "edition_shops" ADD CONSTRAINT "edition_shops_age_bands" CHECK (("edition_shops"."teen_from_age" is null) = ("edition_shops"."adult_from_age" is null) and ("edition_shops"."teen_from_age" is null or ("edition_shops"."teen_from_age" >= 1 and "edition_shops"."adult_from_age" > "edition_shops"."teen_from_age" and "edition_shops"."adult_from_age" <= 150)) and ("edition_shops"."senior_from_age" is null or ("edition_shops"."adult_from_age" is not null and "edition_shops"."senior_from_age" > "edition_shops"."adult_from_age" and "edition_shops"."senior_from_age" <= 150)));--> statement-breakpoint
ALTER TABLE "ticket_types" ADD CONSTRAINT "ticket_types_age_bands" CHECK ("ticket_types"."allows_child" or "ticket_types"."allows_teen" or "ticket_types"."allows_adult" or "ticket_types"."allows_senior");
--> statement-breakpoint
-- A ticket type that allowed an adult keeps selling to the seniors of an edition that sets the
-- senior age (docs/specs/0026-age-band-messages-and-blocks.md, ADR 0166).
UPDATE "ticket_types" SET "allows_senior" = "allows_adult";
