import { Controller } from '@nestjs/common'
import { contract } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { EditionsRepository } from '../editions/editions.repository'
import { EditionMapRepository } from './edition-map.repository'

/**
 * An edition's map: its venue, the travel options that reach it and the spots at or by it, behind
 * the permission of the edition's page (docs/specs/0021-edition-map.md).
 */
@Controller()
export class EditionMapController {
  constructor(
    private readonly editions: EditionsRepository,
    private readonly map: EditionMapRepository,
  ) {}

  @Implement(contract.venue.set)
  @RequireEdition('editionPage', 'write')
  setVenue() {
    return implement(contract.venue.set).handler(({ input }) =>
      this.editions.setVenue(input.params.editionId, input.body),
    )
  }

  @Implement(contract.travelOptions.list)
  @RequireEdition('editionPage', 'read')
  listTravelOptions() {
    return implement(contract.travelOptions.list).handler(({ input }) =>
      this.map.travelOptions(input.params.editionId),
    )
  }

  @Implement(contract.travelOptions.create)
  @RequireEdition('editionPage', 'write')
  createTravelOption() {
    return implement(contract.travelOptions.create).handler(({ input }) =>
      this.map.createTravelOption(input.params.editionId, input.body),
    )
  }

  @Implement(contract.travelOptions.update)
  @RequireEdition('editionPage', 'write')
  updateTravelOption() {
    return implement(contract.travelOptions.update).handler(({ input }) =>
      this.map.updateTravelOption(input.params.editionId, input.params.travelOptionId, input.body),
    )
  }

  @Implement(contract.travelOptions.remove)
  @RequireEdition('editionPage', 'write')
  removeTravelOption() {
    return implement(contract.travelOptions.remove).handler(({ input }) =>
      this.map.removeTravelOption(input.params.editionId, input.params.travelOptionId),
    )
  }

  @Implement(contract.spots.list)
  @RequireEdition('editionPage', 'read')
  listSpots() {
    return implement(contract.spots.list).handler(({ input }) =>
      this.map.spots(input.params.editionId),
    )
  }

  @Implement(contract.spots.create)
  @RequireEdition('editionPage', 'write')
  createSpot() {
    return implement(contract.spots.create).handler(({ input }) =>
      this.map.createSpot(input.params.editionId, input.body),
    )
  }

  @Implement(contract.spots.update)
  @RequireEdition('editionPage', 'write')
  updateSpot() {
    return implement(contract.spots.update).handler(({ input }) =>
      this.map.updateSpot(input.params.editionId, input.params.spotId, input.body),
    )
  }

  @Implement(contract.spots.remove)
  @RequireEdition('editionPage', 'write')
  removeSpot() {
    return implement(contract.spots.remove).handler(({ input }) =>
      this.map.removeSpot(input.params.editionId, input.params.spotId),
    )
  }
}
