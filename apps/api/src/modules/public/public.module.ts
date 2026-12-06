import { Module } from '@nestjs/common'
import { BrandingModule } from '../branding/branding.module'
import { CatalogModule } from '../catalog/catalog.module'
import { LinkPreviewsModule } from '../link-previews/link-previews.module'
import { PartnersModule } from '../partners/partners.module'
import { QuestionsModule } from '../questions/questions.module'
import { EditionMapModule } from '../edition-map/edition-map.module'
import { ShopModule } from '../shop/shop.module'
import { PublicConvention } from './public-convention'
import { PublicController } from './public.controller'
import { PublicRepository } from './public.repository'

@Module({
  imports: [
    BrandingModule,
    LinkPreviewsModule,
    ShopModule,
    CatalogModule,
    PartnersModule,
    QuestionsModule,
    EditionMapModule,
  ],
  controllers: [PublicController],
  providers: [PublicRepository, PublicConvention],
  // The shop's public routes find their convention and their published edition the same way.
  exports: [PublicRepository, PublicConvention],
})
export class PublicModule {}
