import { Injectable } from '@nestjs/common'
import { inOrder } from '../../common/database/in-order'
import { DiscountsRepository, type StoredDiscount } from './discounts.repository'

/**
 * A discount code as a buyer uses it (docs/specs/0008-discount-codes.md, K1-K8). It runs in the
 * transaction of the tenant the shop's address named.
 */
@Injectable()
export class Discounts {
  constructor(private readonly codes: DiscountsRepository) {}

  /**
   * The code a buyer entered, when an order may take it at `at`, as a quote shows it: read with
   * no lock, since an order that then takes the code reads it again under the lock of its row.
   * Read without regard to case; a text that is no code is unknown.
   */
  async usable(editionId: string, entry: string, at: Date): Promise<StoredDiscount | undefined> {
    return open(await this.codes.find(editionId, text(entry)), at)
  }

  /**
   * The code an order takes, or undefined where it cannot: the row of the code is locked, the
   * last lock an order takes, and the code is read behind that lock, so the order is priced by
   * the terms the code has under it and counts its uses alone. The lock and the read are sent
   * together and the database runs them in that order: a code an org ended or changed while the
   * order waited for the lock is the one the read finds.
   */
  async taken(editionId: string, entry: string, at: Date): Promise<StoredDiscount | undefined> {
    const code = text(entry)
    const [locked, found] = await inOrder(
      this.codes.lockEntered(editionId, code),
      this.codes.find(editionId, code),
    )
    // A text that passed to another code between the two is refused: its row is not locked.
    if (!locked || locked.id !== found?.id) return undefined
    return open(found, at)
  }
}

const text = (entry: string) => entry.trim().toLowerCase()

/** The code when an order may take it at `at`: not ended, inside its window, with a use left. */
function open(found: StoredDiscount | undefined, at: Date): StoredDiscount | undefined {
  if (!found || found.endedAt) return undefined
  if (at.getTime() < found.validFrom.getTime() || at.getTime() >= found.validUntil.getTime()) {
    return undefined
  }
  if (found.usageLimit !== null && found.uses >= found.usageLimit) return undefined
  return found
}
