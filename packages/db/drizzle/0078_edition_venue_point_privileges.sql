-- The point of an edition's venue on a map, its latitude and longitude, is set with the venue,
-- by the role that sets the venue.
grant update (venue_latitude, venue_longitude) on editions to opos_app;
--> statement-breakpoint

-- The list of editions reads the point across tenants as it reads the city: anyone reads it of a
-- published edition, and the portal's home page puts the edition on its map by it.
grant select (venue_latitude, venue_longitude) on editions to opos_app_global;
