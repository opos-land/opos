import { randomBytes } from 'node:crypto'
import postgres from 'postgres'
import { migrationUrl } from './migration-url'

// The slugs of the tenants the test suites make, and the freeing of those slugs once their tenants
// are deleted. A deleted tenant's slug is retired for good (docs/ARCHITECTURE.md, Invariants), so
// on a local database that outlives many runs the retired slugs of the tests would only grow. Only
// the suites import this module, through `@opos/db/test-slugs`; the API never does.

/** A prefix names the suite whose tenants carry it: lowercase letters and digits alone. */
const PREFIX = /^[a-z][a-z0-9]*$/

/**
 * How long a retired slug stays before a run frees it: longer than any test takes between
 * deleting a tenant and reading that its slug is refused, so a run on the same database at the
 * same time keeps the slugs its tests still read.
 */
const MARGIN_MINUTES = 10

function requirePrefixes(prefixes: readonly string[]) {
  const bad = prefixes.find((prefix) => !PREFIX.test(prefix))
  if (bad !== undefined || prefixes.length === 0) {
    throw new Error(`A test slug's prefix is lowercase letters and digits; got ${String(bad)}`)
  }
}

/** A tenant's slug for a test: the suite's prefix and sixteen hex digits, never met twice. */
export function testTenantSlug(prefix: string) {
  requirePrefixes([prefix])
  return `${prefix}-${randomBytes(8).toString('hex')}`
}

/**
 * Frees the retired slugs of the suites with these prefixes, as `postgres`, the only role that
 * reaches `retired_tenant_slugs`. A slug frees only when it reads as a test drew it, the prefix and
 * eight or sixteen hex digits, and was retired before the margin. Refuses before it connects
 * unless OPOS_ENV is local, so neither Dev nor production frees a slug; `migrationUrl` then takes a
 * host on the loopback interface alone. Returns how many slugs it freed.
 */
export async function freeRetiredTestSlugs(
  env: NodeJS.ProcessEnv,
  prefixes: readonly string[],
): Promise<number> {
  requirePrefixes(prefixes)
  if (env.OPOS_ENV !== 'local') {
    throw new Error('The retired slugs of the tests are freed where OPOS_ENV is local alone')
  }
  const sql = postgres(migrationUrl(env), { max: 1, onnotice: () => {} })
  try {
    const pattern = `^(${prefixes.join('|')})-([0-9a-f]{8}|[0-9a-f]{16})$`
    const freed = await sql`
      delete from retired_tenant_slugs
      where slug ~ ${pattern}
        and retired_at < now() - ${MARGIN_MINUTES} * interval '1 minute'
    `
    return freed.count
  } finally {
    await sql.end()
  }
}

/**
 * `freeRetiredTestSlugs` before a run: where it refuses or the database does not answer, it says
 * why through `log` and lets the run go on, which then fails as it would have on its own.
 */
export async function freeRetiredTestSlugsWhereLocal(
  env: NodeJS.ProcessEnv,
  prefixes: readonly string[],
  log: (message: string) => void = console.warn,
): Promise<void> {
  requirePrefixes(prefixes)
  try {
    await freeRetiredTestSlugs(env, prefixes)
  } catch (error) {
    log(
      `The retired slugs of earlier runs stay: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}
