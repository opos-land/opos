import { Module } from '@nestjs/common'
import { EditionsModule } from '../editions/editions.module'
import { EditionMapController } from './edition-map.controller'
import { EditionMapRepository } from './edition-map.repository'

/** An edition's map: its venue, travel options and spots (docs/specs/0021-edition-map.md). */
@Module({
  imports: [EditionsModule],
  controllers: [EditionMapController],
  providers: [EditionMapRepository],
  // The public route reads the way to a published edition's venue.
  exports: [EditionMapRepository],
})
export class EditionMapModule {}
