import { describe, expect, it } from 'vitest'
import { type DiscountsRepository, type StoredDiscount } from './discounts.repository'
import { Discounts } from './discounts.service'

// docs/specs/0008-discount-codes.md, K6 and K7: an order takes a code under the lock of the
// code's row, and by the terms the code has once that lock is held.

const code = (changes: Partial<StoredDiscount> = {}): StoredDiscount => ({
  id: 'code-1',
  code: 'early10',
  kind: 'percent',
  percent: 10,
  amountMinor: null,
  usageLimit: 2,
  uses: 0,
  validFrom: new Date('2027-01-01T00:00:00Z'),
  validUntil: new Date('2027-12-31T00:00:00Z'),
  endedAt: null,
  ticketTypeIds: ['standard'],
  addOnIds: [],
  itemIds: [],
  ...changes,
})

/**
 * A repository as the database answers it: the lock and the read are sent together, and the
 * read, which runs behind the lock, finds the code as it is once the lock is held. `locked` is
 * the row the lock took, the code's own unless told, and `null` for none.
 */
function codes(held: StoredDiscount | undefined, locked: { id: string } | null | undefined = held) {
  const calls: string[] = []
  let answered = false
  const answer = <T>(value: T) =>
    Promise.resolve(value).finally(() => {
      answered = true
    })
  const sent = (call: string) => calls.push(answered ? `${call}, after an answer` : call)
  const repository = {
    lockEntered: (_: string, text: string) => {
      sent(`lock ${text}`)
      return answer(locked ? { id: locked.id } : undefined)
    },
    find: (_: string, text: string) => {
      sent(`find ${text}`)
      return answer(held)
    },
  } as unknown as DiscountsRepository
  return { repository, calls }
}

const at = new Date('2027-06-01T00:00:00Z')

describe('the code an order takes', () => {
  it('is read behind the lock of its row, sent with it: the terms it has under the lock hold', async () => {
    const { repository, calls } = codes(code({ percent: 50 }))

    const taken = await new Discounts(repository).taken('edition-1', ' EARLY10 ', at)

    expect(taken).toMatchObject({ percent: 50 })
    expect(calls).toEqual(['lock early10', 'find early10'])
  })

  it('is none when the code was ended, or its window closed, while the order waited for the lock', async () => {
    const ended = codes(code({ endedAt: at }))
    const closed = codes(code({ validUntil: at }))
    const early = codes(code({ validFrom: new Date(at.getTime() + 1) }))
    const deleted = codes(undefined)

    for (const { repository } of [ended, closed, early, deleted]) {
      expect(await new Discounts(repository).taken('edition-1', 'early10', at)).toBeUndefined()
    }
  })

  it('is none once its uses are all held, and a code with no limit is always there', async () => {
    const taken = (held: StoredDiscount) =>
      new Discounts(codes(held).repository).taken('edition-1', 'early10', at)

    expect(await taken(code({ uses: 2 }))).toBeUndefined()
    expect(await taken(code({ uses: 1 }))).toMatchObject({ id: 'code-1' })
    expect(await taken(code({ usageLimit: null, uses: 900 }))).toMatchObject({ id: 'code-1' })
  })

  it('is none when the row it locked is not the code it then reads', async () => {
    // The text passed to another code between the lock and the read: its uses are not counted
    // under a lock of its own row.
    const passed = codes(code({ id: 'code-2' }), { id: 'code-1' })
    const unlocked = codes(code(), null)
    const gone = codes(undefined, { id: 'code-1' })

    for (const { repository } of [passed, unlocked, gone]) {
      expect(await new Discounts(repository).taken('edition-1', 'early10', at)).toBeUndefined()
    }
  })
})

describe('the code a quote shows', () => {
  it('is read with no lock, in lower case', async () => {
    const { repository, calls } = codes(code())

    expect(await new Discounts(repository).usable('edition-1', ' EARLY10 ', at)).toMatchObject({
      id: 'code-1',
    })
    expect(calls).toEqual(['find early10'])
  })

  it('is none when it is ended, outside its window, unknown, or has no use left', async () => {
    for (const held of [
      code({ endedAt: at }),
      code({ validUntil: at }),
      code({ validFrom: new Date(at.getTime() + 1) }),
      code({ uses: 2 }),
      undefined,
    ]) {
      expect(
        await new Discounts(codes(held).repository).usable('edition-1', 'early10', at),
      ).toBeUndefined()
    }
  })
})
