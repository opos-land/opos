import { Module } from '@nestjs/common'
import { CatalogModule } from '../catalog/catalog.module'
import {
  ConnectProviderPreparation,
  ConnectTestProviderPreparation,
} from './connect-provider.preparation'
import { ConsentsController } from './consents.controller'
import { ConsentsRepository } from './consents.repository'
import { DocumentsController } from './documents.controller'
import { DocumentsRepository } from './documents.repository'
import { EditionShopController } from './edition-shop.controller'
import { EditionShopsRepository } from './edition-shops.repository'
import { ProviderAccountRepository } from './provider-account.repository'
import { SellerRepository } from './seller.repository'
import { ShopConditions } from './shop-conditions'
import { ShopVerificationLinksRepository } from './shop-verification-links.repository'
import { ShopController } from './shop.controller'

@Module({
  // The edition's age band settings and the ticket types that allow a band are the catalog's.
  imports: [CatalogModule],
  controllers: [ShopController, EditionShopController, DocumentsController, ConsentsController],
  providers: [
    SellerRepository,
    ProviderAccountRepository,
    EditionShopsRepository,
    ShopVerificationLinksRepository,
    DocumentsRepository,
    ConsentsRepository,
    ShopConditions,
    ConnectProviderPreparation,
    ConnectTestProviderPreparation,
  ],
  // The public route that serves a published version reads which file it points at; the shop's
  // offer reads the documents and the consents of an edition.
  // The public routes of a verification link read the link beside the documents.
  exports: [DocumentsRepository, ConsentsRepository, ShopVerificationLinksRepository],
})
export class ShopModule {}
