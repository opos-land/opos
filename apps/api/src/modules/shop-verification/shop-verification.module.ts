import { Module } from '@nestjs/common'
import { BrandingModule } from '../branding/branding.module'
import { CatalogModule } from '../catalog/catalog.module'
import { CheckoutModule } from '../checkout/checkout.module'
import { EditionMapModule } from '../edition-map/edition-map.module'
import { LinkPreviewsModule } from '../link-previews/link-previews.module'
import { PartnersModule } from '../partners/partners.module'
import { QuestionsModule } from '../questions/questions.module'
import { ShopModule } from '../shop/shop.module'
import { ShopVerificationController } from './shop-verification.controller'
import { ShopVerification } from './shop-verification.service'

/**
 * What the holder of a shop's verification link sees of its edition and its shop
 * (docs/specs/0031-shop-verification-link.md); the routes that issue and end a link are the
 * edition shop's.
 */
@Module({
  imports: [
    BrandingModule,
    CatalogModule,
    CheckoutModule,
    EditionMapModule,
    LinkPreviewsModule,
    PartnersModule,
    QuestionsModule,
    ShopModule,
  ],
  controllers: [ShopVerificationController],
  providers: [ShopVerification],
})
export class ShopVerificationModule {}
