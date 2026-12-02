ALTER TABLE "editions" ADD COLUMN "venue_latitude" double precision;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "venue_longitude" double precision;--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_venue_point_whole" CHECK (("editions"."venue_latitude" is null) = ("editions"."venue_longitude" is null));--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_venue_point_in_range" CHECK ("editions"."venue_latitude" between -90 and 90 and "editions"."venue_longitude" between -180 and 180);