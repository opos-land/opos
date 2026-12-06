import { Module } from '@nestjs/common'
import { CheckoutModule } from '../checkout/checkout.module'
import { EditionMapModule } from '../edition-map/edition-map.module'
import { PartnersModule } from '../partners/partners.module'
import { QuestionsModule } from '../questions/questions.module'
import { PreviewController } from './preview.controller'
import { PreviewRepository } from './preview.repository'

/** The orgs' preview of an edition and its shop (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md). */
@Module({
  imports: [CheckoutModule, PartnersModule, QuestionsModule, EditionMapModule],
  controllers: [PreviewController],
  providers: [PreviewRepository],
})
export class PreviewModule {}
