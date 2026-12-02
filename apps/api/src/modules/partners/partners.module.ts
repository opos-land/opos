import { Module } from '@nestjs/common'
import { PartnersController } from './partners.controller'
import { PartnersRepository } from './partners.repository'

/** An edition's partners (docs/specs/0018-edition-partners.md). */
@Module({
  controllers: [PartnersController],
  providers: [PartnersRepository],
  // The public routes read the partners an edition shows, and which logo is for everyone.
  exports: [PartnersRepository],
})
export class PartnersModule {}
