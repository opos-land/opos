import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll } from 'vitest'
import { migrationUrl } from '../src/migration-url'
import { testTenantSlug } from '../src/test-slugs'
import { SLUG_PREFIX } from './slugs'

// Every role connects to the host and database of DATABASE_MIGRATION_URL.
export const url = (user: string, password: string) => {
  const target = new URL(migrationUrl())
  target.username = user
  target.password = password
  return target.toString()
}

const required = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is missing from packages/db/.env; run pnpm stack:init`)
  return value
}

/** The passwords of the runtime roles, as pnpm db:roles set them. */
export const appPassword = required('OPOS_APP_PASSWORD')
export const appGlobalPassword = required('OPOS_APP_GLOBAL_PASSWORD')
export const adminPassword = required('OPOS_ADMIN_PASSWORD')
/** The local stack gives Supabase's own roles the password of postgres. */
const localPassword = new URL(migrationUrl()).password

const connect = (connectionUrl: string) => postgres(connectionUrl, { max: 2, onnotice: () => {} })

/** The postgres role, as migrations and the scripts run. */
export const migrator = connect(migrationUrl())
const appUrl = url('opos_app', appPassword)
export const app = connect(appUrl)
export const global = connect(url('opos_app_global', appGlobalPassword))
/** opos_admin, the role of the admin routes. */
export const admin = connect(url('opos_admin', adminPassword))

/** A connection that has never run set_config, for checks that need a clean session. */
export const freshApp = () => postgres(appUrl, { max: 1, onnotice: () => {} })
export const authAdmin = connect(url('supabase_auth_admin', localPassword))
/** The image's only true superuser, for changes even postgres may not make (role ownership). */
export const supabaseAdmin = connect(url('supabase_admin', localPassword))

const tenantIds: string[] = []
/** Removes the tenant after the test file, like the tenants created by createTenant(). */
export const trackTenant = (id: string) => tenantIds.push(id)
const userIds: string[] = []

afterAll(async () => {
  // An order keeps its edition, and so its tenant: the orders of a test's tenants go first.
  await migrator`delete from orders where tenant_id = any(${tenantIds}::uuid[])`
  await migrator`delete from tenants where id = any(${tenantIds}::uuid[])`
  await authAdmin`delete from auth.users where id = any(${userIds}::uuid[])`
  await Promise.all(
    [migrator, app, global, admin, authAdmin, supabaseAdmin].map((sql) => sql.end()),
  )
})

export const unique = () => randomUUID().slice(0, 8)

/** A user as Supabase Auth writes it; confirmed unless the test needs an unconfirmed address. */
export async function createUser(
  meta: Record<string, string> = {},
  { confirmed = true }: { confirmed?: boolean } = {},
) {
  const id = randomUUID()
  const email = `User-${unique()}@Example.test`
  const confirmedAt = confirmed ? new Date() : null
  userIds.push(id)
  await authAdmin`
    insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
    values (${id}, ${email}, ${confirmedAt}, ${authAdmin.json(meta)})
  `
  return { id, email }
}

/**
 * An account an admin's grant accepts: confirmed, with a password and a verified factor, both
 * written as Supabase Auth stores them.
 */
export async function createAdminCandidate() {
  const user = await createUser()
  await setPassword(user.id)
  await addFactor(user.id)
  return user
}

export const setPassword = (userId: string) =>
  authAdmin`update auth.users set encrypted_password = '$2a$10$stored-hash' where id = ${userId}`

/** What every factor `addFactor` writes holds, in base32, for a test that computes its code. */
export const FACTOR_BASE32 = 'JBSWY3DPEHPK3PXP'

export async function addFactor(userId: string, status: 'unverified' | 'verified' = 'verified') {
  const [factor] = await authAdmin<{ id: string }[]>`
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
    values (gen_random_uuid(), ${userId}, gen_random_uuid()::text, 'totp', ${status}, now(), now(), ${FACTOR_BASE32})
    returning id
  `
  return factor!.id
}

export const removeFactors = (userId: string) =>
  authAdmin`delete from auth.mfa_factors where user_id = ${userId}`

export async function createTenant() {
  const slug = testTenantSlug(SLUG_PREFIX)
  const head = await createUser()
  const id = await migrator.begin(async (sql) => {
    const [tenant] = await sql<{ id: string }[]>`
      insert into tenants (slug, name) values (${slug}, ${slug}) returning id
    `
    await sql`
      insert into tenant_memberships (account_id, tenant_id, role) values (${head.id}, ${tenant!.id}, 'head')
    `
    return tenant!.id
  })
  tenantIds.push(id)
  return { id, slug, headId: head.id }
}

export async function createEdition(tenantId: string, values: { isActive?: boolean } = {}) {
  const [edition] = await migrator<{ id: string }[]>`
    insert into editions (tenant_id, slug, name, starts_at, ends_at, is_active)
    values (${tenantId}, ${unique()}, 'Edition', '2026-06-01', '2026-06-03', ${values.isActive ?? false})
    returning id
  `
  return edition!.id
}

export async function createProgramItem(tenantId: string, editionId: string) {
  const [item] = await migrator<{ id: string }[]>`
    insert into program_items (tenant_id, edition_id, title, starts_at, ends_at)
    values (${tenantId}, ${editionId}, 'Item', '2026-06-01 10:00Z', '2026-06-01 11:00Z')
    returning id
  `
  return item!.id
}

export const inTenant = <T>(tenantId: string, run: (sql: postgres.TransactionSql) => Promise<T>) =>
  app.begin(async (sql) => {
    await sql`select set_config('app.tenant_id', ${tenantId}, true)`
    return run(sql)
  })
