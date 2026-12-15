import { drizzle } from 'drizzle-orm/pg-proxy'
import { describe, expect, it } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { OrderEmailsRepository } from './order-emails.repository'

/** The repository over a database that holds nothing and keeps the text of what it is asked. */
function asked() {
  const queries: string[] = []
  const db = drizzle(
    (query) => {
      queries.push(query)
      return Promise.resolve({ rows: [] })
    },
    // The names of the columns as the tenant client writes them.
    { casing: 'snake_case' },
  )
  const context = { tx: () => db } as unknown as TenantContextService
  return { emails: new OrderEmailsRepository(context), queries }
}

describe('the account of the recipient of an order’s email', () => {
  // A column named without its table is read as the column of whichever table holds that name:
  // one added to either table would change what is compared, and the read would report nothing.
  it('is matched to the order by columns named with their tables', async () => {
    const { emails, queries } = asked()

    expect(await emails.account('ada@example.test', 'an-order')).toBeUndefined()

    expect(queries).toHaveLength(1)
    expect(queries[0]).toContain('"order_accounts"."account_id" = "accounts"."id"')
    expect(queries[0]).toMatch(/"order_accounts"\."order_id" = \$\d/)
  })
})

// docs/specs/0032-stripe.md, N10: an email of a payment is written from the payment it names.
describe('the payment an order’s email tells of', () => {
  it('is the one the email names, of its order and confirmed', async () => {
    const { emails, queries } = asked()

    expect(await emails.payment('an-order', 'an-attempt')).toBeUndefined()

    expect(queries).toHaveLength(1)
    expect(queries[0]).toMatch(/"payment_attempts"\."order_id" = \$\d/)
    expect(queries[0]).toContain('"payment_attempts"."confirmed_at" is not null')
    expect(queries[0]).toMatch(/"payment_attempts"\."id" = \$\d/)
  })

  it('is the one of its order confirmed last for an email that names none', async () => {
    const { emails, queries } = asked()

    expect(await emails.payment('an-order', null)).toBeUndefined()

    expect(queries).toHaveLength(1)
    expect(queries[0]).toMatch(/"payment_attempts"\."order_id" = \$\d/)
    expect(queries[0]).toContain('"payment_attempts"."confirmed_at" is not null')
    expect(queries[0]).not.toContain('"payment_attempts"."id" =')
    expect(queries[0]).toContain('order by "payment_attempts"."confirmed_at" desc')
  })
})
