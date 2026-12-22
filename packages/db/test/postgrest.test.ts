import { describe, expect, it } from 'vitest'
import { migrator } from './db'

// Supabase keeps PostgREST running with the Data API off and points it at a schema that does not
// exist, which fills the logs with errors; it is given an empty schema instead
// (docs/adr/0203-point-postgrest-at-an-empty-schema-while-the-data-api-is-off.md).

const SCHEMA = 'pgrst_no_exposed_schemas'

describe('the schema PostgREST exposes', () => {
  it('is the empty schema, through the settings of the authenticator role', async () => {
    const [role] = await migrator<{ config: string[] | null }[]>`
      select rolconfig as config from pg_roles where rolname = 'authenticator'
    `
    expect(role?.config).toContain(`pgrst.db_schemas=${SCHEMA}`)
  })

  it('exists and holds nothing', async () => {
    const [schema] = await migrator<{ objects: number }[]>`
      select
        (select count(*) from pg_class where relnamespace = n.oid)::int
        + (select count(*) from pg_proc where pronamespace = n.oid)::int
        + (select count(*) from pg_type where typnamespace = n.oid)::int as objects
      from pg_namespace n
      where n.nspname = ${SCHEMA}
    `
    expect(schema).toEqual({ objects: 0 })
  })

  it('grants nothing to any role but its owner', async () => {
    const [schema] = await migrator<{ acl: string[] | null }[]>`
      select nspacl::text[] as acl from pg_namespace where nspname = ${SCHEMA}
    `
    expect(schema).toEqual({ acl: null })
  })
})
