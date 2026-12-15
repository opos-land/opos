import { Injectable } from '@nestjs/common'
import { type OpenedShopVerification } from '@opos/contract'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { inOrder } from '../../common/database/in-order'
import { notFound, suspendedAsNotFound } from '../../common/errors/api-error'
import { type RouteRateLimitName, RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { AddOnsRepository } from '../catalog/add-ons.repository'
import { MerchandiseRepository } from '../catalog/merchandise.repository'
import { OfferService } from '../checkout/offer.service'
import { hashOf } from '../checkout/codes'
import { LogoRepository } from '../branding/logo.repository'
import { EditionMapRepository } from '../edition-map/edition-map.repository'
import { ADD_ON_PICTURE_KIND, PARTNER_LOGO_KIND } from '../files/kinds'
import { LinkPreviewsRepository } from '../link-previews/link-previews.repository'
import { PartnersRepository } from '../partners/partners.repository'
import { QuestionsRepository } from '../questions/questions.repository'
import {
  type OpenedVerificationLink,
  ShopVerificationLinksRepository,
} from '../shop/shop-verification-links.repository'

/** What a picture of a verification link names: its file's kind, its identifier and its tenant. */
export interface VerificationPicture {
  tenantId: string
  editionId: string
  kind: string
  fileId: string
}

/** The pictures a verification link serves: merchandise, add-ons and partners (V7). */
export type PictureKind = 'merchandise' | 'add-on' | 'partner'

/**
 * What the holder of a shop's verification link sees
 * (docs/specs/0030-shop-verification-link.md). A token names no tenant: the link is found across
 * tenants by the hash of its token, which answers its tenant alone, and the link, its edition and
 * everything the page shows are read in that tenant's own transaction, by reads that filter on
 * the tenant themselves. A token that opens nothing, for whatever reason, is not found alike.
 */
@Injectable()
export class ShopVerification {
  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    private readonly limiter: RouteRateLimiter,
    private readonly links: ShopVerificationLinksRepository,
    private readonly offers: OfferService,
    private readonly logos: LogoRepository,
    private readonly linkPreviews: LinkPreviewsRepository,
    private readonly partners: PartnersRepository,
    private readonly questions: QuestionsRepository,
    private readonly map: EditionMapRepository,
    private readonly merchandise: MerchandiseRepository,
    private readonly addOns: AddOnsRepository,
  ) {}

  /**
   * What `read` makes of the link a token names, in its tenant's transaction; not found for a
   * token nobody made, an ended link, an expired one, an edition taken back and a suspended
   * convention, all alike. A link that is found is counted here against itself, by its hash, from
   * whatever address it is opened from; a token that finds nothing is refused as `opensNothing`
   * tells, for the route to count.
   */
  private async found<T>(
    token: string,
    counted: RouteRateLimitName,
    read: (tenantId: string, link: OpenedVerificationLink) => Promise<T>,
    now: Date,
  ): Promise<T> {
    const tokenHash = hashOf(token)
    const tenantId = await this.global.shopVerificationLinkTenant(tokenHash)
    if (!tenantId) throw notFound('verification link')
    return this.context
      .withTenant(tenantId, async () => {
        const link = await this.links.opened(tenantId, tokenHash, now)
        if (!link) throw notFound('verification link')
        await this.limiter.consume(counted, `link:${tokenHash}`)
        return read(tenantId, link)
      })
      .catch(suspendedAsNotFound('verification link'))
  }

  /**
   * The convention as its public page shows it, the edition as the public edition, the parts of
   * its page, and the shop's offer under V2-V5, with until when the link opens.
   */
  open(token: string, now = new Date()): Promise<OpenedShopVerification> {
    return this.found(
      token,
      'shopVerificationOpensOfLink',
      async (tenantId, { edition, convention, expiresAt }) => {
        const [logo, linkPreview, offer, partners, questions, gettingThere] = await inOrder(
          this.logos.find(tenantId),
          this.linkPreviews.convention(tenantId),
          this.offers.verification(tenantId, edition.id, now),
          this.partners.shown(edition.id),
          this.questions.shown(edition.id),
          this.map.gettingThere(edition.id),
        )
        return {
          convention: { ...convention, logo, linkPreview },
          edition,
          parts: { partners, questions, gettingThere },
          offer,
          expiresAt: expiresAt.toISOString(),
        }
      },
      now,
    )
  }

  /**
   * The picture a link serves of the file named: of the link's edition alone, an item, add-on or
   * partner that is not hidden, the edition published or not; undefined for any other file. The
   * storage is read outside this, by the route.
   */
  picture(
    token: string,
    kind: PictureKind,
    fileId: string,
    now = new Date(),
  ): Promise<VerificationPicture | undefined> {
    return this.found(
      token,
      'shopVerificationFilesOfLink',
      async (tenantId, { edition }) => {
        const within = edition.id
        if (kind === 'merchandise') {
          const shown = await this.merchandise.shownFile(tenantId, fileId, within)
          return shown && { tenantId, ...shown }
        }
        if (kind === 'add-on') {
          const shown = await this.addOns.shownPictureFile(tenantId, fileId, within)
          return shown && { tenantId, kind: ADD_ON_PICTURE_KIND, ...shown }
        }
        const shown = await this.partners.shownLogoFile(tenantId, fileId, within)
        return shown && { tenantId, kind: PARTNER_LOGO_KIND, ...shown }
      },
      now,
    )
  }
}
