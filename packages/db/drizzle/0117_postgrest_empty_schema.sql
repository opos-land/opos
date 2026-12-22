-- With the Data API off, Supabase keeps PostgREST running and points it at a schema that does not
-- exist, so every reload of its schema cache logs an error. PostgREST is given an empty schema
-- instead, which it loads without error and which exposes nothing
-- (docs/adr/0203-point-postgrest-at-an-empty-schema-while-the-data-api-is-off.md).
create schema pgrst_no_exposed_schemas;
--> statement-breakpoint
alter role authenticator set pgrst.db_schemas = 'pgrst_no_exposed_schemas';
--> statement-breakpoint
-- PostgREST rereads its configuration and its schema cache once the migration commits.
notify pgrst;
