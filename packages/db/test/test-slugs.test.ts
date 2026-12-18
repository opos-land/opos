import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { freeRetiredTestSlugs, freeRetiredTestSlugsWhereLocal } from '../src/test-slugs'
import { migrator } from './db'

const hex = (bytes: number) => randomBytes(bytes).toString('hex')

// Prefixes of this run alone, so that no other suite's slug, nor a run of this file in another
// checkout on the same database, is freed or kept by it.
const PREFIX = `sweep${hex(4)}`
const OTHER = `other${hex(4)}`

/** The slugs this file retired, deleted after each test. */
const retiredHere: string[] = []

/** Retires a slug as the trigger of `tenants` would have, `minutesAgo` minutes before now. */
const retire = async (slug: string, minutesAgo: number) => {
  retiredHere.push(slug)
  await migrator`
    insert into retired_tenant_slugs (slug, retired_at)
    values (${slug}, now() - ${minutesAgo} * interval '1 minute')
  `
}

const isRetired = async (slug: string) =>
  (await migrator`select 1 from retired_tenant_slugs where slug = ${slug}`).length === 1

afterEach(async () => {
  const slugs = retiredHere.splice(0)
  await migrator`delete from retired_tenant_slugs where slug = any(${slugs}::text[])`
})

/** A database that refuses every connection: reaching it fails at once. */
const CLOSED_PORT_URL = 'postgres://postgres:secret@127.0.0.1:1/postgres'

describe('freeRetiredTestSlugs', () => {
  it('frees the slugs of its prefixes retired before the margin', async () => {
    const slugs = [`${PREFIX}-${hex(4)}`, `${PREFIX}-${hex(8)}`, `${OTHER}-${hex(8)}`]
    for (const slug of slugs) await retire(slug, 60)

    const freed = await freeRetiredTestSlugs(process.env, [PREFIX, OTHER])

    // No other run retires a slug of this file's prefixes, so the count is exactly this test's.
    expect(freed).toBe(slugs.length)
    for (const slug of slugs) expect(await isRetired(slug), slug).toBe(false)
  })

  it('frees a slug retired just over ten minutes ago and keeps one retired just under', async () => {
    const older = `${PREFIX}-${hex(8)}`
    const newer = `${PREFIX}-${hex(8)}`
    await retire(older, 11)
    await retire(newer, 9)

    await freeRetiredTestSlugs(process.env, [PREFIX])

    expect(await isRetired(older)).toBe(false)
    expect(await isRetired(newer), 'a running test may still read it').toBe(true)
  })

  it('keeps a slug of another prefix and one that no test draws', async () => {
    const slugs = [
      `${PREFIX}x-${hex(8)}`,
      `x${PREFIX}-${hex(8)}`,
      `x${OTHER}-${hex(8)}`,
      `${PREFIX}-convention`,
      `${OTHER}-convention`,
      `${PREFIX}-${hex(5).slice(0, 9)}`,
      `${OTHER}-${hex(8)}-new`,
    ]
    for (const slug of slugs) await retire(slug, 60)

    await freeRetiredTestSlugs(process.env, [PREFIX, OTHER])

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

  it('refuses an empty list of prefixes, naming it', async () => {
    await expect(freeRetiredTestSlugs(process.env, [])).rejects.toThrow(/no prefix/i)
  })
})

describe('freeRetiredTestSlugsWhereLocal', () => {
  it('frees the slugs as freeRetiredTestSlugs does and says nothing', async () => {
    const slug = `${PREFIX}-${hex(8)}`
    await retire(slug, 60)
    const log = vi.fn()

    await freeRetiredTestSlugsWhereLocal(process.env, [PREFIX], { log, ci: false })

    expect(await isRetired(slug)).toBe(false)
    expect(log).not.toHaveBeenCalled()
  })

  it('frees nothing and says why where OPOS_ENV is not local', async () => {
    const slug = `${PREFIX}-${hex(8)}`
    await retire(slug, 60)
    const log = vi.fn()
    const env = { DATABASE_MIGRATION_URL: process.env.DATABASE_MIGRATION_URL, OPOS_ENV: 'dev' }

    await freeRetiredTestSlugsWhereLocal(env, [PREFIX], { log, ci: false })

    expect(await isRetired(slug)).toBe(true)
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/OPOS_ENV is local/))
  })

  it('refuses a bad prefix rather than saying it and going on', async () => {
    const log = vi.fn()

    await expect(
      freeRetiredTestSlugsWhereLocal(process.env, ['sweep|.*'], { log, ci: false }),
    ).rejects.toThrow(/prefix/)
    expect(log).not.toHaveBeenCalled()
  })

  it('says why and lets the run go on when the database does not answer', async () => {
    const log = vi.fn()

    await freeRetiredTestSlugsWhereLocal(
      { DATABASE_MIGRATION_URL: CLOSED_PORT_URL, OPOS_ENV: 'local' },
      [PREFIX],
      { log, ci: false },
    )

    expect(log).toHaveBeenCalledWith(expect.stringMatching(/retired slugs/))
  })

  it('fails the run in CI, where the stack is local and up, rather than saying why', async () => {
    const log = vi.fn()
    const env = { DATABASE_MIGRATION_URL: process.env.DATABASE_MIGRATION_URL, OPOS_ENV: undefined }

    await expect(freeRetiredTestSlugsWhereLocal(env, [PREFIX], { log, ci: true })).rejects.toThrow(
      /OPOS_ENV is local/,
    )
    expect(log).not.toHaveBeenCalled()
  })
})
