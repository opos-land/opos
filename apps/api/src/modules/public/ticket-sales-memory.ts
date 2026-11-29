import { Injectable, Logger } from '@nestjs/common'
import { type ListedTicketSales } from '@opos/contract'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError } from '../../common/errors/api-error'
import { EditionTicketSales } from './edition-ticket-sales'

/** How long the list answers what it read of an edition's sales without reading them again. */
export const FRESH_MS = 5 * 60_000
/** How long it may answer what it read at all, where reading anew failed. */
export const KEPT_MS = 30 * 60_000
/** How many editions' sales are read at once, each in its tenant's transaction. */
export const READ_AT_ONCE = 4

/** What was read of an edition's sales, null where they could not be read. */
interface Remembered {
  sales: ListedTicketSales | null
  /** When they were read: past KEPT_MS, they are dropped. */
  readAt: number
  /** When to read them anew: a read that failed is not tried again before it either. */
  nextReadAt: number
}

/** What one read found: the sales, null where they could not be read, or a suspended tenant. */
type Found = ListedTicketSales | null | 'suspended'

/**
 * Where the ticket sales of the coming editions on the list stand, kept in the API's memory, so
 * that the home page's visitors do not each open a transaction of every listed edition's tenant.
 * An edition's sales are read in its tenant's transaction as its shop's offer shows them, at most
 * once in five minutes; past them, the list reads them again before it answers. A read that fails
 * answers what was read before, for half an hour at most, or null, and is not tried again for five
 * minutes; an edition whose tenant was suspended meanwhile is left out. Reads run a few at a time,
 * whoever asks for them, and requests that ask for one edition at once read it once.
 */
@Injectable()
export class TicketSalesMemory {
  private readonly logger = new Logger(TicketSalesMemory.name)
  private readonly remembered = new Map<string, Remembered>()
  private readonly reading = new Map<string, Promise<Found>>()
  private running = 0
  private readonly waiting: (() => void)[] = []

  constructor(
    private readonly context: TenantContextService,
    private readonly sales: EditionTicketSales,
  ) {}

  /** The sales of each edition by its id; one whose tenant was suspended meanwhile is not there. */
  async of(
    editions: readonly { id: string; tenantId: string }[],
    now = Date.now(),
  ): Promise<Map<string, ListedTicketSales | null>> {
    for (const [id, known] of this.remembered) {
      if (now - known.readAt > KEPT_MS) this.remembered.delete(id)
    }
    const answer = new Map<string, ListedTicketSales | null>()
    const due: { id: string; tenantId: string }[] = []
    for (const edition of editions) {
      const known = this.remembered.get(edition.id)
      if (known && now < known.nextReadAt) answer.set(edition.id, known.sales)
      else due.push(edition)
    }
    const found = await Promise.all(due.map((edition) => this.read(edition, now)))
    due.forEach((edition, at) => {
      const sales = found[at]!
      if (sales !== 'suspended') answer.set(edition.id, sales)
    })
    return answer
  }

  /** Reads an edition's sales once, however many ask for them while the read runs. */
  private read(edition: { id: string; tenantId: string }, now: number): Promise<Found> {
    const running = this.reading.get(edition.id)
    if (running) return running
    const reading = this.limited(() =>
      this.context.withTenant(edition.tenantId, () => this.sales.of(edition.id)),
    )
      .then(
        (sales): Found => {
          this.remembered.set(edition.id, { sales, readAt: now, nextReadAt: now + FRESH_MS })
          return sales
        },
        (error: unknown): Found => {
          if (error instanceof ApiError && error.code === 'tenant.suspended') {
            this.remembered.delete(edition.id)
            return 'suspended'
          }
          const reason = error instanceof Error ? error.message : String(error)
          this.logger.warn(`The ticket sales of edition ${edition.id} could not be read: ${reason}`)
          // Not asked of the database again for five minutes: every visitor would ask it otherwise.
          const known = this.remembered.get(edition.id)
          if (known) {
            known.nextReadAt = now + FRESH_MS
            return known.sales
          }
          this.remembered.set(edition.id, { sales: null, readAt: now, nextReadAt: now + FRESH_MS })
          return null
        },
      )
      .finally(() => this.reading.delete(edition.id))
    this.reading.set(edition.id, reading)
    return reading
  }

  /** Runs a read once fewer than READ_AT_ONCE run, in the order they came. */
  private async limited<T>(work: () => Promise<T>): Promise<T> {
    if (this.running >= READ_AT_ONCE) {
      await new Promise<void>((resolve) => this.waiting.push(resolve))
    } else {
      this.running += 1
    }
    try {
      return await work()
    } finally {
      const next = this.waiting.shift()
      if (next) next()
      else this.running -= 1
    }
  }
}
