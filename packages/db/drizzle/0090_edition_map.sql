CREATE TYPE "public"."spot_kind" AS ENUM('entrance', 'ticket-desk', 'information', 'building', 'sleeping-room', 'food', 'first-aid', 'other');--> statement-breakpoint
CREATE TYPE "public"."travel_option_kind" AS ENUM('metro', 'tram', 'bus', 'train', 'car-park', 'bike-racks', 'route');--> statement-breakpoint
CREATE TABLE "edition_spots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"kind" "spot_kind" NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"opening_hours" text,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edition_spots_name" CHECK (char_length(btrim("edition_spots"."name")) between 1 and 100),
	CONSTRAINT "edition_spots_description" CHECK (btrim("edition_spots"."description") <> '' and char_length("edition_spots"."description") <= 200),
	CONSTRAINT "edition_spots_opening_hours" CHECK (btrim("edition_spots"."opening_hours") <> '' and char_length("edition_spots"."opening_hours") <= 100),
	CONSTRAINT "edition_spots_point_in_range" CHECK ("edition_spots"."latitude" between -90 and 90 and "edition_spots"."longitude" between -180 and 180),
	CONSTRAINT "edition_spots_position" CHECK ("edition_spots"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "edition_travel_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"kind" "travel_option_kind" NOT NULL,
	"name" text NOT NULL,
	"lines" text[] DEFAULT '{}' NOT NULL,
	"walk_minutes" integer,
	"description" text,
	"latitude" double precision,
	"longitude" double precision,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edition_travel_options_name" CHECK (char_length(btrim("edition_travel_options"."name")) between 1 and 100),
	CONSTRAINT "edition_travel_options_lines" CHECK (cardinality("edition_travel_options"."lines") <= 12 and array_position("edition_travel_options"."lines", null) is null and (cardinality("edition_travel_options"."lines") = 0 or ("edition_travel_options"."kind" in ('metro', 'tram', 'bus', 'train') and array_to_string("edition_travel_options"."lines", chr(10)) ~ '^\S([^\n]{0,8}\S)?(\n\S([^\n]{0,8}\S)?)*$'))),
	CONSTRAINT "edition_travel_options_walk_minutes" CHECK ("edition_travel_options"."walk_minutes" between 1 and 120),
	CONSTRAINT "edition_travel_options_description" CHECK (btrim("edition_travel_options"."description") <> '' and char_length("edition_travel_options"."description") <= 200),
	CONSTRAINT "edition_travel_options_point_whole" CHECK (("edition_travel_options"."latitude" is null) = ("edition_travel_options"."longitude" is null)),
	CONSTRAINT "edition_travel_options_point_in_range" CHECK ("edition_travel_options"."latitude" between -90 and 90 and "edition_travel_options"."longitude" between -180 and 180),
	CONSTRAINT "edition_travel_options_route_point" CHECK ("edition_travel_options"."kind" <> 'route' or "edition_travel_options"."latitude" is null),
	CONSTRAINT "edition_travel_options_position" CHECK ("edition_travel_options"."position" >= 1)
);
--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "venue_note" text;--> statement-breakpoint
ALTER TABLE "edition_spots" ADD CONSTRAINT "edition_spots_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition_travel_options" ADD CONSTRAINT "edition_travel_options_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "edition_spots_tenant_edition_position_idx" ON "edition_spots" USING btree ("tenant_id","edition_id","position");--> statement-breakpoint
CREATE INDEX "edition_travel_options_tenant_edition_position_idx" ON "edition_travel_options" USING btree ("tenant_id","edition_id","position");--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_venue_note" CHECK ("editions"."venue_note" ~ '\S' and char_length("editions"."venue_note") <= 300);