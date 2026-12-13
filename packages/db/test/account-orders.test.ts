import { describe, expect, it } from 'vitest'
import { globalReads } from '../src/verify'
import { createEdition, createTenant, createUser, global, migrator } from './db'

// An account's orders across conventions (docs/specs/0025-account-orders-across-conventions.md):
// the editions that hold an order attached to the account are found across tenants, and nothing
// else of an order is read there.

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

let made = 0
const next = () => `${(made += 1)}`.padStart(6, '0')

async function attachedOrder(at: Place, accountId: string) {
  const [row] = await migrator<{ id: string }[]>`
    insert into orders ${migrator({
      tenant_id: at.tenant,
      edition_id: at.edition,
      number: `A${next()}333`.replace(/[01]/g, '3'),
      status: 'paid',
      email: 'buyer@example.test',
      holder_name: 'Ada',
      total_minor: 0,
      holds: true,
      result_token_hash: `${next()}${Math.random()}`.padStart(64, 'c'),
    })}
    returning id
  `
  await migrator`
    insert into order_accounts (tenant_id, edition_id, order_id, account_id)
    values (${at.tenant}, ${at.edition}, ${row!.id}, ${accountId})
  `
  return row!.id
}

describe('the editions of an account’s orders across tenants', () => {
  it('are found by the account, which answers the tenant, the edition and when alone', async () => {
    const [a, b] = [await place(), await place()]
    const [buyer, other] = [await createUser(), await createUser()]
    await attachedOrder(a, buyer.id)
    await attachedOrder(b, buyer.id)
    await attachedOrder(b, other.id)

    const found = await global<{ tenant_id: string; edition_id: string }[]>`
      select tenant_id, edition_id, created_at from order_accounts where account_id = ${buyer.id}
    `

    expect(found.map((row) => row.edition_id).sort()).toEqual([a.edition, b.edition].sort())
  })

  it('let opos_app_global read nothing else of an attachment, and write nothing', async () => {
    const columns = await migrator<{ column: string }[]>`
      select a.attname as column from pg_attribute a
      where a.attrelid = 'public.order_accounts'::regclass and a.attnum > 0 and not a.attisdropped
    `
    const reads = globalReads
      .filter((read) => read.startsWith('order_accounts.'))
      .map((read) => read.split('.')[1])
    expect(reads.sort()).toEqual(['account_id', 'created_at', 'edition_id', 'tenant_id'])
    for (const { column } of columns) {
      const read = global.unsafe(`select ${column} from order_accounts limit 1`)
      if (reads.includes(column)) await read
      else await expect(read, column).rejects.toThrow(/permission denied/)
    }
    for (const statement of [
      'delete from order_accounts where false',
      'update order_accounts set created_at = now() where false',
      `insert into order_accounts (tenant_id, edition_id, order_id, account_id)
        select tenant_id, edition_id, order_id, account_id from order_accounts where false`,
    ]) {
      await expect(global.unsafe(statement), statement).rejects.toThrow(/permission denied/)
    }
  })

  // The lookup runs across every tenant on the pool all public pages share: an account's rows
  // are found by an index, never by reading every convention's.
  it('are found through an index led by the account', async () => {
    const indexes = await migrator<{ indexdef: string }[]>`
      select indexdef from pg_indexes
      where schemaname = 'public' and tablename = 'order_accounts'
    `
    expect(indexes.map(({ indexdef }) => indexdef)).toContainEqual(
      expect.stringMatching(/USING btree \(account_id\)$/),
    )
  })
})
