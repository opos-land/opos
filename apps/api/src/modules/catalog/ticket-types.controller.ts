import { Controller } from '@nestjs/common'
import { type AgeBand, contract, tiersOverlap as overlapping } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { AgeBandSettingsRepository } from './age-band-settings.repository'
import { ageBandBlocked, invalidField, tiersOverlap } from './catalog.errors'
import { HoldsRepository } from './holds.repository'
import { TicketTypesRepository } from './ticket-types.repository'

/**
 * The ticket types of an edition, behind the tickets permission of the edition
 * (docs/specs/0003-catalog.md). A ticket type has one price at a moment or none: tiers that
 * overlap are refused here by their own code, and by the exclusion constraint of the table
 * whatever wrote the row.
 */
@Controller()
export class TicketTypesController {
  constructor(
    private readonly ticketTypes: TicketTypesRepository,
    private readonly holds: HoldsRepository,
    private readonly ageBands: AgeBandSettingsRepository,
  ) {}

  /**
   * No ticket type allows an age band its edition blocks
   * (docs/specs/0026-age-band-messages-and-blocks.md, A5; docs/ARCHITECTURE.md, Invariants).
   * Blocking a band takes the same lock, the tenant's write lock, so a band is never blocked and
   * allowed at once.
   */
  private async checkBands(editionId: string, allowed: readonly AgeBand[] | undefined) {
    if (!allowed) return
    const blocked = await this.ageBands.blocked(editionId)
    const refused = blocked.filter((band) => allowed.includes(band))
    if (refused.length > 0) throw ageBandBlocked(refused)
  }

  @Implement(contract.catalog.ticketTypes.list)
  @RequireEdition('tickets', 'read')
  list() {
    return implement(contract.catalog.ticketTypes.list).handler(({ input }) =>
      this.ticketTypes.list(input.params.editionId),
    )
  }

  @Implement(contract.catalog.ticketTypes.create)
  @RequireEdition('tickets', 'write')
  create() {
    return implement(contract.catalog.ticketTypes.create).handler(async ({ input }) => {
      const { editionId } = input.params
      if (overlapping(input.body.tiers ?? [])) throw tiersOverlap()
      await this.checkBands(editionId, input.body.ageBands)
      await this.ticketTypes.checkOffers(editionId, input.body)
      return this.ticketTypes.create(editionId, input.body)
    })
  }

  @Implement(contract.catalog.ticketTypes.update)
  @RequireEdition('tickets', 'write')
  update() {
    return implement(contract.catalog.ticketTypes.update).handler(async ({ input }) => {
      const { editionId, ticketTypeId } = input.params
      const stored = await this.ticketTypes.get(editionId, ticketTypeId)
      const {
        tiers,
        saleStartsAt = stored.saleStartsAt,
        saleEndsAt = stored.saleEndsAt,
      } = input.body
      if (Date.parse(saleEndsAt) <= Date.parse(saleStartsAt)) {
        throw invalidField('saleEndsAt', 'The sale window ends after it starts')
      }
      if (tiers && overlapping(tiers)) throw tiersOverlap()
      await this.checkBands(editionId, input.body.ageBands)
      await this.ticketTypes.checkOffers(editionId, input.body)
      if (input.body.capacity !== undefined) {
        await this.holds.fits('ticket-type', editionId, stored.id, input.body.capacity)
      }
      return this.ticketTypes.update(editionId, stored.id, input.body)
    })
  }

  @Implement(contract.catalog.ticketTypes.remove)
  @RequireEdition('tickets', 'write')
  remove() {
    return implement(contract.catalog.ticketTypes.remove).handler(async ({ input }) => {
      const { editionId, ticketTypeId } = input.params
      const stored = await this.ticketTypes.get(editionId, ticketTypeId)
      await this.ticketTypes.remove(editionId, stored.id)
    })
  }
}
