import { type ListedTicketSales } from '@opos/contract'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { tenantSuspended } from '../../common/errors/api-error'
import { type EditionTicketSales } from './edition-ticket-sales'
import { FRESH_MS, KEPT_MS, READ_AT_ONCE, TicketSalesMemory } from './ticket-sales-memory'

const START = Date.parse('2027-02-01T10:00:00.000Z')

const onSale = (fromMinor: number): ListedTicketSales => ({
  state: 'on-sale',
  fromMinor,
  toMinor: fromMinor,
})

/** What each edition's sales stand at, by its id, as the next read finds them. */
const stand = new Map<string, ListedTicketSales | Error>()
const read = vi.fn((editionId: string) => {
  const sales = stand.get(editionId)
  return sales instanceof Error ? Promise.reject(sales) : Promise.resolve(sales!)
})
/** The tenant each read opened its transaction in, with the edition it read there. */
const opened: [string, string][] = []
let tenantOpen = ''
const context = {
  withTenant: <T>(tenantId: string, work: () => Promise<T>) => {
    tenantOpen = tenantId
    return work()
  },
} as unknown as TenantContextService
const sales = {
  of: (editionId: string) => {
    opened.push([tenantOpen, editionId])
    return read(editionId)
  },
} as unknown as EditionTicketSales

const edition = (id: string) => ({ id, tenantId: `tenant of ${id}` })

let memory: TicketSalesMemory

beforeEach(() => {
  stand.clear()
  read.mockClear()
  opened.length = 0
  memory = new TicketSalesMemory(context, sales)
})

describe('the ticket sales the list remembers', () => {
  it('holds them fresh for five minutes and answers them for half an hour at most', () => {
    expect([FRESH_MS, KEPT_MS]).toEqual([5 * 60_000, 30 * 60_000])
  })

  it("reads an edition's sales in its tenant's transaction, then answers them from memory while they are fresh", async () => {
    stand.set('a', onSale(12000))

    expect((await memory.of([edition('a')], START)).get('a')).toEqual(onSale(12000))
    expect(opened.map(([tenant]) => tenant)).toEqual(['tenant of a'])

    stand.set('a', onSale(9000))
    expect((await memory.of([edition('a')], START + FRESH_MS - 1)).get('a')).toEqual(onSale(12000))
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads anew before it answers sales no longer fresh', async () => {
    stand.set('a', onSale(12000))
    await memory.of([edition('a')], START)
    stand.set('a', { state: 'sold-out' })

    expect((await memory.of([edition('a')], START + FRESH_MS)).get('a')).toEqual({
      state: 'sold-out',
    })
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('reads an edition two requests ask for at once a single time', async () => {
    stand.set('a', onSale(12000))

    const answers = await Promise.all([
      memory.of([edition('a')], START),
      memory.of([edition('a')], START),
    ])

    expect(answers.map((answer) => answer.get('a'))).toEqual([onSale(12000), onSale(12000)])
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("answers null for an edition whose sales cannot be read, and the others' as they stand", async () => {
    stand.set('a', new Error('statement timeout'))
    stand.set('b', onSale(6000))

    const answer = await memory.of([edition('a'), edition('b')], START)

    expect(answer.get('a')).toBeNull()
    expect(answer.get('b')).toEqual(onSale(6000))
  })

  it('asks no more of an edition whose read failed for five minutes', async () => {
    stand.set('a', new Error('statement timeout'))
    await memory.of([edition('a')], START)

    expect((await memory.of([edition('a')], START + FRESH_MS - 1)).get('a')).toBeNull()
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('keeps what it read when reading it anew fails, asks again five minutes later, and drops it after half an hour', async () => {
    stand.set('a', onSale(12000))
    await memory.of([edition('a')], START)
    stand.set('a', new Error('statement timeout'))

    expect((await memory.of([edition('a')], START + FRESH_MS)).get('a')).toEqual(onSale(12000))
    expect((await memory.of([edition('a')], START + 2 * FRESH_MS - 1)).get('a')).toEqual(
      onSale(12000),
    )
    expect(read).toHaveBeenCalledTimes(2)
    expect((await memory.of([edition('a')], START + 2 * FRESH_MS)).get('a')).toEqual(onSale(12000))
    expect(read).toHaveBeenCalledTimes(3)
    expect((await memory.of([edition('a')], START + KEPT_MS + 1)).get('a')).toBeNull()
  })

  it('leaves out an edition whose convention was suspended meanwhile', async () => {
    stand.set('a', tenantSuspended())
    stand.set('b', onSale(6000))

    const answer = await memory.of([edition('a'), edition('b')], START)

    expect(answer.has('a')).toBe(false)
    expect(answer.get('b')).toEqual(onSale(6000))
  })

  it(`reads at most ${READ_AT_ONCE} editions at once, each in its own tenant's transaction`, async () => {
    const ids = Array.from({ length: READ_AT_ONCE * 2 + 1 }, (_, at) => `e${at}`)
    let running = 0
    let most = 0
    read.mockImplementation(async () => {
      running += 1
      most = Math.max(most, running)
      await new Promise((resolve) => setTimeout(resolve, 1))
      running -= 1
      return onSale(1000)
    })

    const answer = await memory.of(ids.map(edition), START)

    expect(answer.size).toBe(ids.length)
    expect(most).toBe(READ_AT_ONCE)
    expect(opened.toSorted()).toEqual(ids.map((id) => [`tenant of ${id}`, id]).toSorted())
  })
})
