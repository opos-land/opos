import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  freeRetiredTestSlugs,
  freeRetiredTestSlugsWhereLocal,
  testTenantSlug,
} from '../src/test-slugs'
import { migrator } from './db'

// The prefixes of this file alone, so that no other suite's slug is freed or kept by it.
const PREFIX = 'sweep'
const OTHER = 'sweepother'

const hex = (bytes: number) => randomBytes(bytes).toString('hex')

/** Retires a slug as the trigger of `tenants` would have, `minutesAgo` minutes before now. */
const retire = (slug: string, minutesAgo: number) =>
  migrator`
    insert into retired_tenant_slugs (slug, retired_at)
    values (${slug}, now() - ${minutesAgo} * interval '1 minute')
  `

const isRetired = async (slug: string) =>
  (await migrator`select 1 from retired_tenant_slugs where slug = ${slug}`).length === 1

afterEach(async () => {
  await migrator`delete from retired_tenant_slugs where slug like ${`${PREFIX}%`}`
})

/** A database that refuses every connection: reaching it fails at once. */
const CLOSED_PORT_URL = 'postgres://postgres:secret@127.0.0.1:1/postgres'

describe('testTenantSlug', () => {
  it('names a slug with its prefix and sixteen hex digits, a new one each time', () => {
    const slug = testTenantSlug('api')

    expect(slug).toMatch(/^api-[0-9a-f]{16}$/)
    expect(testTenantSlug('api')).not.toBe(slug)
  })

  it('refuses a prefix that is not lowercase letters and digits', () => {
    expect(() => testTenantSlug('api|.*')).toThrow(/prefix/)
  })
})

describe('freeRetiredTestSlugs', () => {
  it('frees the slugs of its prefixes retired before the margin', async () => {
    const slugs = [`${PREFIX}-${hex(4)}`, `${PREFIX}-${hex(8)}`, `${OTHER}-${hex(8)}`]
    for (const slug of slugs) await retire(slug, 60)

    const freed = await freeRetiredTestSlugs(process.env, [PREFIX, OTHER])

    expect(freed).toBeGreaterThanOrEqual(slugs.length)
    for (const slug of slugs) expect(await isRetired(slug), slug).toBe(false)
  })

  it('keeps a slug retired within the margin, which a running test may still read', async () => {
    const slug = `${PREFIX}-${hex(8)}`
    await retire(slug, 1)

    await freeRetiredTestSlugs(process.env, [PREFIX])

    expect(await isRetired(slug)).toBe(true)
  })

  it('keeps a slug of another prefix and one that no test draws', async () => {
    const slugs = [
      `${OTHER}-${hex(8)}`,
      `${PREFIX}-convention`,
      `${PREFIX}-${hex(5).slice(0, 9)}`,
      `${PREFIX}x-${hex(8)}`,
    ]
    for (const slug of slugs) await retire(slug, 60)

    await freeRetiredTestSlugs(process.env, [PREFIX])

    for (const slug of slugs) expect(await isRetired(slug), slug).toBe(true)
  })

  it.each([undefined, 'dev', 'production'])(
    'refuses where OPOS_ENV is %s, before it connects',
    async (environment) => {
      const env = { DATABASE_MIGRATION_URL: CLOSED_PORT_URL, OPOS_ENV: environment }

      await expect(freeRetiredTestSlugs(env, [PREFIX])).rejects.toThrow(/OPOS_ENV is local/)
    },
  )

  it('refuses a database off the loopback interface', async () => {
    const env = {
      DATABASE_MIGRATION_URL: 'postgres://postgres:secret@db.example.com:5432/postgres',
      OPOS_ENV: 'local',
    }

    await expect(freeRetiredTestSlugs(env, [PREFIX])).rejects.toThrow(/remote host/)
  })

  it('refuses a prefix that is not lowercase letters and digits', async () => {
    await expect(freeRetiredTestSlugs(process.env, ['sweep|.*'])).rejects.toThrow(/prefix/)
  })
})

describe('freeRetiredTestSlugsWhereLocal', () => {
  it('frees the slugs as freeRetiredTestSlugs does and says nothing', async () => {
    const slug = `${PREFIX}-${hex(8)}`
    await retire(slug, 60)
    const log = vi.fn()

    await freeRetiredTestSlugsWhereLocal(process.env, [PREFIX], log)

    expect(await isRetired(slug)).toBe(false)
    expect(log).not.toHaveBeenCalled()
  })

  it('frees nothing and says why where OPOS_ENV is not local', async () => {
    const slug = `${PREFIX}-${hex(8)}`
    await retire(slug, 60)
    const log = vi.fn()
    const env = { DATABASE_MIGRATION_URL: process.env.DATABASE_MIGRATION_URL, OPOS_ENV: 'dev' }

    await freeRetiredTestSlugsWhereLocal(env, [PREFIX], log)

    expect(await isRetired(slug)).toBe(true)
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/OPOS_ENV is local/))
  })

  it('says why and lets the run go on when the database does not answer', async () => {
    const log = vi.fn()

    await freeRetiredTestSlugsWhereLocal(
      { DATABASE_MIGRATION_URL: CLOSED_PORT_URL, OPOS_ENV: 'local' },
      [PREFIX],
      log,
    )

    expect(log).toHaveBeenCalledWith(expect.stringMatching(/retired slugs/))
  })
})
