import { afterAll, describe, expect, it } from 'vitest'
import { adminDb, migrationDb } from '../src/client'
import { migrationUrl } from '../src/migration-url'
import {
  createTenant,
  deleteTenant,
  renameTenant,
  restoreTenant,
  suspendTenant,
} from '../src/tenants'
import { testTenantSlug } from '../src/test-slugs'
import { adminPassword, createUser, migrator, trackTenant, unique, url } from './db'
import { SLUG_PREFIX } from './slugs'

// The tenant functions run as the roles that call them: opos_admin behind the admin routes, and
// postgres in the seed and the fixtures.
const pools = {
  opos_admin: adminDb(url('opos_admin', adminPassword), { max: 2 }),
  postgres: migrationDb(migrationUrl(), { max: 2 }),
}
afterAll(() => Promise.all(Object.values(pools).map((db) => db.$client.end())))

const slug = () => testTenantSlug(SLUG_PREFIX)
const missing = '00000000-0000-4000-8000-000000000000'

class Rollback extends Error {}

describe.each(Object.entries(pools))('as %s', (_, db) => {
  const tenant = async () => {
    const head = await createUser()
    const created = await createTenant(db, { slug: slug(), name: 'Tenant', headEmail: head.email })
    trackTenant(created.id)
    return created
  }
  const row = async (id: string) =>
    (
      await migrator<{ slug: string; suspended_at: Date | null }[]>`
        select slug, suspended_at from tenants where id = ${id}
      `
    )[0]

  describe('createTenant', () => {
    it('creates the tenant with its head in one transaction', async () => {
      const head = await createUser()

      const created = await createTenant(db, {
        slug: slug(),
        name: ' Convention ',
        headEmail: head.email.toUpperCase(),
        defaultLocale: 'en',
        timezone: 'Europe/Prague',
      })
      trackTenant(created.id)

      const [found] = await migrator`
        select t.name, t.default_locale, t.timezone, t.suspended_at, m.account_id, m.role
        from tenants t join tenant_memberships m on m.tenant_id = t.id where t.id = ${created.id}
      `
      expect(found).toEqual({
        name: 'Convention',
        default_locale: 'en',
        timezone: 'Europe/Prague',
        suspended_at: null,
        account_id: head.id,
        role: 'head',
      })
      expect(created.headAccountId).toBe(head.id)
    })

    it('refuses a taken slug and leaves the existing tenant alone', async () => {
      const head = await createUser()
      const taken = slug()
      trackTenant(
        (await createTenant(db, { slug: taken, name: 'First', headEmail: head.email })).id,
      )

      await expect(
        createTenant(db, { slug: taken, name: 'Second', headEmail: head.email }),
      ).rejects.toMatchObject({ code: 'tenant.slug-taken' })
      const rows = await migrator`select name from tenants where slug = ${taken}`
      expect(rows).toEqual([{ name: 'First' }])
    })

    it('refuses an unknown head email and creates nothing', async () => {
      const free = slug()

      await expect(
        createTenant(db, {
          slug: free,
          name: 'Nobody',
          headEmail: `nobody-${unique()}@example.test`,
        }),
      ).rejects.toMatchObject({ code: 'account.not-found' })
      expect(await migrator`select 1 from tenants where slug = ${free}`).toHaveLength(0)
    })

    it('refuses a head whose email is not confirmed and creates nothing', async () => {
      const head = await createUser({}, { confirmed: false })
      const free = slug()

      await expect(
        createTenant(db, { slug: free, name: 'Unconfirmed', headEmail: head.email }),
      ).rejects.toMatchObject({ code: 'account.unconfirmed' })
      expect(await migrator`select 1 from tenants where slug = ${free}`).toHaveLength(0)
    })

    it.each([
      [{ slug: 'Bad_Slug' }, 'tenant.slug-invalid'],
      [{ slug: 'panel' }, 'tenant.slug-reserved'],
      // The panel's account page.
      [{ slug: 'account' }, 'tenant.slug-reserved'],
      // The portal's pages beside a convention's at its root, the paths the frontends' server
      // answers itself, and the portal's former prefix.
      [{ slug: 'privacy' }, 'tenant.slug-reserved'],
      [{ slug: 'terms' }, 'tenant.slug-reserved'],
      [{ slug: 'for-organizers' }, 'tenant.slug-reserved'],
      [{ slug: 'register' }, 'tenant.slug-reserved'],
      [{ slug: 'profiles' }, 'tenant.slug-reserved'],
      [{ slug: 'order' }, 'tenant.slug-reserved'],
      [{ slug: 'verify' }, 'tenant.slug-reserved'],
      [{ slug: 'assets' }, 'tenant.slug-reserved'],
      [{ slug: 'healthz' }, 'tenant.slug-reserved'],
      [{ slug: 'conventions' }, 'tenant.slug-reserved'],
      [{ name: '  ' }, 'tenant.name-empty'],
      [{ defaultLocale: 'cs' }, 'tenant.locale-invalid'],
      [{ timezone: 'Mars/Olympus' }, 'tenant.timezone-invalid'],
    ])('refuses %o with %s', async (override, code) => {
      await expect(
        createTenant(db, { slug: slug(), name: 'X', headEmail: 'x@example.test', ...override }),
      ).rejects.toMatchObject({ code })
    })

    it('refuses the slug of a deleted tenant', async () => {
      const gone = await tenant()
      await suspendTenant(db, gone.id)
      await deleteTenant(db, gone.id)
      const head = await createUser()

      await expect(
        createTenant(db, { slug: gone.slug, name: 'Heir', headEmail: head.email }),
      ).rejects.toMatchObject({ code: 'tenant.slug-retired' })
      expect(await migrator`select 1 from tenants where slug = ${gone.slug}`).toHaveLength(0)
    })

    // The insert waits on the unique index for the deletion to commit and is then refused by
    // the slug it retired, not by a conflict.
    it('refuses the slug of a tenant whose deletion is still open', async () => {
      const gone = await tenant()
      const head = await createUser()
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      let deleted!: () => void
      const deleting = new Promise<void>((resolve) => (deleted = resolve))

      const deletion = migrator.begin(async (sql) => {
        await sql`delete from tenants where id = ${gone.id}`
        deleted()
        await held
      })
      await deleting
      let settled = false
      const creation = createTenant(db, { slug: gone.slug, name: 'Heir', headEmail: head.email })
        .catch((error: unknown) => error)
        .finally(() => (settled = true))
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(settled).toBe(false)
      release()
      await deletion

      expect(await creation).toMatchObject({ code: 'tenant.slug-retired' })
      expect(await migrator`select 1 from tenants where slug = ${gone.slug}`).toHaveLength(0)
    })

    it('creates the tenant in the transaction of its caller, and goes with it', async () => {
      const head = await createUser()
      const free = slug()

      await db
        .transaction(async (tx) => {
          const created = await createTenant(tx, {
            slug: free,
            name: 'Held',
            headEmail: head.email,
          })
          expect(created.slug).toBe(free)
          throw new Rollback()
        })
        .catch((error: unknown) => {
          if (!(error instanceof Rollback)) throw error
        })

      expect(await migrator`select 1 from tenants where slug = ${free}`).toHaveLength(0)
    })
  })

  describe('renameTenant', () => {
    it('moves the tenant, found by its identifier, to the new slug', async () => {
      const { id, slug: current } = await tenant()
      const next = slug()

      expect(await renameTenant(db, { id, newSlug: next })).toEqual({ id, slug: next })
      expect((await row(id))?.slug).toBe(next)
      // The slug a tenant left is free at once.
      const head = await createUser()
      trackTenant(
        (await createTenant(db, { slug: current, name: 'Next', headEmail: head.email })).id,
      )
    })

    it('refuses a slug taken by another tenant and changes nothing', async () => {
      const [first, second] = await Promise.all([tenant(), tenant()])

      await expect(renameTenant(db, { id: first.id, newSlug: second.slug })).rejects.toMatchObject({
        code: 'tenant.slug-taken',
      })
      expect((await row(first.id))?.slug).toBe(first.slug)
    })

    it('refuses an unknown tenant, a malformed slug and a reserved one', async () => {
      const { id, slug: current } = await tenant()

      await expect(renameTenant(db, { id: missing, newSlug: slug() })).rejects.toMatchObject({
        code: 'tenant.not-found',
      })
      await expect(renameTenant(db, { id, newSlug: 'Bad_Slug' })).rejects.toMatchObject({
        code: 'tenant.slug-invalid',
      })
      await expect(renameTenant(db, { id, newSlug: 'scanner' })).rejects.toMatchObject({
        code: 'tenant.slug-reserved',
      })
      expect((await row(id))?.slug).toBe(current)
    })

    it('refuses the slug of a deleted tenant and changes nothing', async () => {
      const [kept, gone] = await Promise.all([tenant(), tenant()])
      await suspendTenant(db, gone.id)
      await deleteTenant(db, gone.id)

      await expect(renameTenant(db, { id: kept.id, newSlug: gone.slug })).rejects.toMatchObject({
        code: 'tenant.slug-retired',
      })
      expect((await row(kept.id))?.slug).toBe(kept.slug)
    })
  })

  describe('suspendTenant and restoreTenant', () => {
    it('suspends a tenant once and restores it once', async () => {
      const { id, slug: current } = await tenant()

      expect(await suspendTenant(db, id)).toEqual({ id, slug: current, changed: true })
      const suspendedAt = (await row(id))?.suspended_at
      expect(suspendedAt).toBeInstanceOf(Date)
      // Suspending a suspended tenant changes nothing, the moment it was suspended included.
      expect(await suspendTenant(db, id)).toEqual({ id, slug: current, changed: false })
      expect((await row(id))?.suspended_at).toEqual(suspendedAt)

      expect(await restoreTenant(db, id)).toEqual({ id, slug: current, changed: true })
      expect((await row(id))?.suspended_at).toBeNull()
      expect(await restoreTenant(db, id)).toEqual({ id, slug: current, changed: false })
    })

    it('leaves everything the tenant owns as it was', async () => {
      const { id, headAccountId } = await tenant()
      const [edition] = await migrator<{ id: string }[]>`
        insert into editions (tenant_id, slug, name, starts_at, ends_at)
        values (${id}, 'kept', 'Kept', '2026-06-01', '2026-06-03') returning id
      `

      await suspendTenant(db, id)
      await restoreTenant(db, id)

      expect(await migrator`select id from editions where tenant_id = ${id}`).toEqual([
        { id: edition!.id },
      ])
      expect(
        await migrator`select account_id, role from tenant_memberships where tenant_id = ${id}`,
      ).toEqual([{ account_id: headAccountId, role: 'head' }])
    })

    it('refuses an unknown tenant', async () => {
      await expect(suspendTenant(db, missing)).rejects.toMatchObject({ code: 'tenant.not-found' })
      await expect(restoreTenant(db, missing)).rejects.toMatchObject({ code: 'tenant.not-found' })
    })
  })

  describe('deleteTenant', () => {
    it('deletes a suspended tenant with everything it owns, and leaves the accounts', async () => {
      const { id, slug: current, headAccountId } = await tenant()
      const [edition] = await migrator<{ id: string }[]>`
        insert into editions (tenant_id, slug, name, starts_at, ends_at)
        values (${id}, 'last', 'Last', '2026-06-01', '2026-06-03') returning id
      `
      const [item] = await migrator<{ id: string }[]>`
        insert into program_items (tenant_id, edition_id, title, starts_at, ends_at)
        values (${id}, ${edition!.id}, 'Item', '2026-06-01 10:00Z', '2026-06-01 11:00Z')
        returning id
      `
      await migrator`
        insert into program_item_likes (tenant_id, program_item_id, account_id)
        values (${id}, ${item!.id}, ${headAccountId})
      `
      await suspendTenant(db, id)

      expect(await deleteTenant(db, id)).toEqual({ id, slug: current })

      for (const table of [
        'tenant_memberships',
        'editions',
        'program_items',
        'program_item_likes',
      ]) {
        expect(
          await migrator`select 1 from ${migrator(table)} where tenant_id = ${id}`,
          table,
        ).toHaveLength(0)
      }
      expect(await row(id)).toBeUndefined()
      expect(await migrator`select 1 from accounts where id = ${headAccountId}`).toHaveLength(1)
    })

    // An order is kept for years after its edition, so nothing that deletes its tenant deletes
    // it: the order keeps its edition, and the edition its tenant.
    it('refuses a suspended tenant that holds an order and deletes nothing', async () => {
      const { id } = await tenant()
      const [edition] = await migrator<{ id: string }[]>`
        insert into editions (tenant_id, slug, name, starts_at, ends_at)
        values (${id}, 'sold', 'Sold', '2026-06-01', '2026-06-03') returning id
      `
      const [type] = await migrator<{ id: string }[]>`
        insert into ticket_types (tenant_id, edition_id, name, sale_starts_at, sale_ends_at,
          allows_child, allows_teen, allows_adult, position)
        values (${id}, ${edition!.id}, 'Standard', '2026-01-01', '2099-01-01', true, true, true, 1)
        returning id
      `
      const [order] = await migrator<{ id: string }[]>`
        insert into orders (tenant_id, edition_id, number, status, email, holder_name, age_band,
          total_minor, holds, result_token_hash)
        values (${id}, ${edition!.id}, 'KEPTKEPTKE', 'paid', 'buyer@example.test', 'Ada', 'adult',
          0, true, repeat('0', 64))
        returning id
      `
      await migrator`
        insert into order_lines (tenant_id, edition_id, order_id, kind, ticket_type_id, quantity,
          unit_amount_minor, amount_minor)
        values (${id}, ${edition!.id}, ${order!.id}, 'ticket', ${type!.id}, 1, 0, 0)
      `
      await suspendTenant(db, id)

      await expect(deleteTenant(db, id)).rejects.toMatchObject({ code: 'tenant.has-orders' })
      expect(await row(id)).toBeDefined()
      expect(await migrator`select 1 from orders where tenant_id = ${id}`).toHaveLength(1)

      // Once it holds none, it goes as any other.
      await migrator`delete from orders where tenant_id = ${id}`
      expect(await deleteTenant(db, id)).toMatchObject({ id })
    })

    // docs/adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md: a test order records no
    // sale, so it goes with its convention and keeps it from no deletion, with what it holds.
    it('deletes a suspended tenant whose orders are test orders, with them', async () => {
      const { id } = await tenant()
      const [edition] = await migrator<{ id: string }[]>`
        insert into editions (tenant_id, slug, name, starts_at, ends_at)
        values (${id}, 'tried', 'Tried', '2026-06-01', '2026-06-03') returning id
      `
      const [type] = await migrator<{ id: string }[]>`
        insert into ticket_types (tenant_id, edition_id, name, sale_starts_at, sale_ends_at,
          allows_child, allows_teen, allows_adult, position)
        values (${id}, ${edition!.id}, 'Standard', '2026-01-01', '2099-01-01', true, true, true, 1)
        returning id
      `
      const [order] = await migrator<{ id: string }[]>`
        insert into orders (tenant_id, edition_id, number, status, email, holder_name, age_band,
          total_minor, holds, result_token_hash, test)
        values (${id}, ${edition!.id}, 'TESTTESTTE', 'paid', 'tester@example.test', 'Ada',
          'adult', 0, true, repeat('0', 64), true)
        returning id
      `
      await migrator`
        insert into order_lines (tenant_id, edition_id, order_id, kind, ticket_type_id, quantity,
          unit_amount_minor, amount_minor)
        values (${id}, ${edition!.id}, ${order!.id}, 'ticket', ${type!.id}, 1, 0, 0)
      `
      await suspendTenant(db, id)

      expect(await deleteTenant(db, id)).toMatchObject({ id })
      expect(await row(id)).toBeUndefined()
      expect(await migrator`select 1 from orders where tenant_id = ${id}`).toHaveLength(0)
    })

    it('refuses a tenant that is not suspended and deletes nothing', async () => {
      const { id } = await tenant()

      await expect(deleteTenant(db, id)).rejects.toMatchObject({ code: 'tenant.not-suspended' })
      expect(await row(id)).toBeDefined()
    })

    it('refuses an unknown tenant', async () => {
      await expect(deleteTenant(db, missing)).rejects.toMatchObject({ code: 'tenant.not-found' })
    })

    // The deletion waits for the restore and then judges the row again: one statement both
    // checks the suspension and deletes.
    it('refuses a tenant restored by a transaction still open when the deletion starts', async () => {
      const { id } = await tenant()
      await suspendTenant(db, id)
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      let locked!: () => void
      const restoring = new Promise<void>((resolve) => (locked = resolve))

      const restore = migrator.begin(async (sql) => {
        await sql`update tenants set suspended_at = null where id = ${id}`
        locked()
        await held
      })
      await restoring
      let settled = false
      const deletion = deleteTenant(db, id)
        .catch((error: unknown) => error)
        .finally(() => (settled = true))
      // Long enough for the deletion to reach the row lock, where it waits.
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(settled).toBe(false)
      release()
      await restore

      expect(await deletion).toMatchObject({ code: 'tenant.not-suspended' })
      expect(await row(id)).toMatchObject({ suspended_at: null })
    })

    it('rolls back with the transaction of its caller', async () => {
      const { id } = await tenant()
      await suspendTenant(db, id)

      await db
        .transaction(async (tx) => {
          await deleteTenant(tx, id)
          throw new Rollback()
        })
        .catch((error: unknown) => {
          if (!(error instanceof Rollback)) throw error
        })

      expect(await row(id)).toBeDefined()
    })
  })
})
