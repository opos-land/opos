import { Module } from '@nestjs/common'
import { BrandingModule } from '../branding/branding.module'
import { LinkPreviewsController } from './link-previews.controller'
import { LinkPreviewsRepository } from './link-previews.repository'

@Module({
  imports: [BrandingModule],
  controllers: [LinkPreviewsController],
  providers: [LinkPreviewsRepository],
  // The public routes read what a shared link shows.
  exports: [LinkPreviewsRepository],
})
export class LinkPreviewsModule {}
