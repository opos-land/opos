import { Controller } from '@nestjs/common'
import { contract, editionListPlace, type ListedEdition } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { notFound, suspendedAsNotFound } from '../../common/errors/api-error'
import { Slots } from '../../common/http/slots'
import { isUuid } from '../../common/uuid'
import { LogoRepository } from '../branding/logo.repository'
import { AddOnsRepository } from '../catalog/add-ons.repository'
import { MerchandiseRepository } from '../catalog/merchandise.repository'
import { FilesService } from '../files/files.service'
import {
  ADD_ON_PICTURE_KIND,
  CONVENTION_LINK_PREVIEW_KIND,
  DOCUMENT_KIND,
  EDITION_LINK_PREVIEW_KIND,
  LOGO_KIND,
  PARTNER_LOGO_KIND,
} from '../files/kinds'
import { LinkPreviewsRepository } from '../link-previews/link-previews.repository'
import { PartnersRepository } from '../partners/partners.repository'
import { QuestionsRepository } from '../questions/questions.repository'
import { EditionMapRepository } from '../edition-map/edition-map.repository'
import { DocumentsRepository } from '../shop/documents.repository'
import { PublicConvention } from './public-convention'
import { PublicRepository } from './public.repository'
import { ticketSales } from './ticket-sales'

// Without sign-in and without X-Tenant-Slug: the address names the tenant, and each request opens
// its context with withTenant.
@Controller()
export class PublicController {
  /**
   * The reads of coming editions' ticket sales one process runs at once, and two of one client
   * address: one page may read many rows, on the pool every tenant's public pages share.
   */
  private readonly comingReads = new Slots(4, 2, 15_000, 'reads of coming editions')

  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    private readonly convention: PublicConvention,
    private readonly repository: PublicRepository,
    private readonly logos: LogoRepository,
    private readonly linkPreviews: LinkPreviewsRepository,
    private readonly files: FilesService,
    private readonly documents: DocumentsRepository,
    private readonly merchandise: MerchandiseRepository,
    private readonly addOns: AddOnsRepository,
    private readonly partners: PartnersRepository,
    private readonly questions: QuestionsRepository,
    private readonly map: EditionMapRepository,
  ) {}

  private tenant(slug: string) {
    return this.convention.tenant(slug)
  }

  private inConvention<T>(slug: string, read: () => Promise<T>) {
    return this.convention.within(slug, read)
  }

  @Implement(contract.public.tenant)
  tenantInfo() {
    return implement(contract.public.tenant).handler(async ({ input }) => {
      const { id, name, defaultLocale, timezone } = await this.tenant(input.params.slug)
      const { logo, linkPreview } = await this.context
        .withTenant(id, async () => ({
          logo: await this.logos.find(id),
          linkPreview: await this.linkPreviews.convention(id),
        }))
        .catch(suspendedAsNotFound('convention'))
      return { name, defaultLocale, timezone, logo, linkPreview }
    })
  }

  /** The ticket sales of coming editions, read in a slot of the client address. */
  private async ticketSalesOf(ids: string[]) {
    const release = await this.comingReads.take(this.context.clientAddress())
    try {
      return await this.global.listedTicketSales(ids)
    } finally {
      release()
    }
  }

  /**
   * The list of editions on the portal's home page, read across conventions. A coming edition
   * says where its ticket sales stand, told by the rules of the shop's offer from one read across
   * tenants for the whole page, which opens no tenant's transaction; of what that read holds, the
   * answer carries the summary alone. An edition unpublished or whose convention was suspended
   * meanwhile leaves the page. A full page names the place of its last row, by the moment its
   * part is ordered by, for the next one to continue from.
   */
  @Implement(contract.public.editionList)
  editionList() {
    return implement(contract.public.editionList).handler(async ({ input }) => {
      const { period, limit } = input.query
      const after = input.query.after ? editionListPlace.read(input.query.after) : null
      const listed = await this.global.listedEditions({
        period,
        limit,
        after: after ?? undefined,
      })
      const at = new Date()
      const sales =
        period === 'coming' ? await this.ticketSalesOf(listed.map(({ id }) => id)) : undefined
      const editions = listed.flatMap((edition): ListedEdition[] => {
        if (!sales) return [{ ...edition, ticketSales: null }]
        const read = sales.get(edition.id)
        if (!read) return []
        // The read leaves out the hidden ticket types; only the summary goes into the answer.
        const types = read.ticketTypes.map((type) => ({ ...type, hidden: false }))
        const held = new Map(read.ticketTypes.map((type) => [type.id, type.held]))
        return [{ ...edition, ticketSales: ticketSales(read.open, types, held, at) }]
      })
      // The place the next page continues from is the last row read, listed or not.
      const last = listed.length < limit ? undefined : listed.at(-1)
      return {
        editions,
        next: last
          ? editionListPlace.write(
              new Date(period === 'coming' ? last.startsAt : last.endsAt),
              last.id,
            )
          : null,
      }
    })
  }

  /**
   * A variant of the convention's logo, for anyone. Only the file the logo points at now is read:
   * a replaced one, another convention's and any file of another kind are not found. The check
   * runs in a short transaction of the tenant; the storage is then read outside every transaction,
   * as the tenant the address named, which the request store never holds: nobody was admitted to
   * it.
   */
  @Implement(contract.public.logoFile)
  logoFile() {
    return implement(contract.public.logoFile).handler(async ({ input }) => {
      const { slug, fileId, variant } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(fileId)) throw notFound('file')
      const logo = await this.context
        .withTenant(tenant.id, () => this.logos.find(tenant.id))
        .catch(suspendedAsNotFound('convention'))
      if (logo?.fileId !== fileId) throw notFound('file')
      const file = await this.files
        .open(LOGO_KIND, fileId, { variant, tenantId: tenant.id })
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: true })
    })
  }

  /**
   * The picture of the preview of a shared link, for anyone (docs/specs/0024-link-previews.md,
   * I5): the convention's page's, or that of the page or the shop of a published edition. An
   * unpublished edition's, a replaced one, another convention's and any file of another kind are
   * unknown addresses. Checked and read as the logo is.
   */
  @Implement(contract.public.linkPreviewFile)
  linkPreviewFile() {
    return implement(contract.public.linkPreviewFile).handler(async ({ input }) => {
      const { slug, fileId, variant } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(fileId)) throw notFound('file')
      const picture = await this.context
        .withTenant(tenant.id, () => this.linkPreviews.publicFile(tenant.id, fileId))
        .catch(suspendedAsNotFound('convention'))
      if (!picture) throw notFound('file')
      const file = await this.files
        .open(
          picture.editionId ? EDITION_LINK_PREVIEW_KIND : CONVENTION_LINK_PREVIEW_KIND,
          picture.fileId,
          { variant, tenantId: tenant.id, editionId: picture.editionId ?? undefined },
        )
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: true })
    })
  }

  /**
   * A published version of a legal document, for anyone, as a download: a buyer reads what they
   * accepted for as long as the convention is on the platform. The edition's publication does not
   * bind it, in either direction: a version is readable by its address from the moment it is
   * published, whether its edition is published, was, or never was, and also once its document
   * is hidden. Only a file a version of this convention points at is read; the check runs in a
   * short transaction of the tenant, and the storage is then read outside every transaction, as
   * the tenant the address named. No cache keeps the answer, so a deleted document and a suspended
   * convention stop answering at once.
   */
  @Implement(contract.public.documentVersion)
  documentVersion() {
    return implement(contract.public.documentVersion).handler(async ({ input }) => {
      const { slug, versionId } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(versionId)) throw notFound('document version')
      const version = await this.context
        .withTenant(tenant.id, () => this.documents.versionFile(tenant.id, versionId))
        .catch(suspendedAsNotFound('convention'))
      if (!version) throw notFound('document version')
      const file = await this.files
        .open(DOCUMENT_KIND, version.fileId, { editionId: version.editionId, tenantId: tenant.id })
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: false })
    })
  }

  /**
   * A picture or a size chart of a merchandise item, for anyone, once the item is shown in the
   * shop of a published edition (docs/specs/0003-catalog.md, M9): a hidden item's, an unpublished
   * edition's and another convention's file are unknown addresses. The check runs in a short
   * transaction of the tenant the address named, and the storage is then read outside every
   * transaction, as that tenant. A file never changes, so the answer may be cached.
   */
  @Implement(contract.public.merchandiseFile)
  merchandiseFile() {
    return implement(contract.public.merchandiseFile).handler(async ({ input }) => {
      const { slug, fileId, variant } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(fileId)) throw notFound('file')
      const shown = await this.context
        .withTenant(tenant.id, () => this.merchandise.shownFile(tenant.id, fileId))
        .catch(suspendedAsNotFound('convention'))
      if (!shown) throw notFound('file')
      const file = await this.files
        .open(shown.kind, shown.fileId, {
          variant,
          editionId: shown.editionId,
          tenantId: tenant.id,
        })
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: true })
    })
  }

  /**
   * The picture of an add-on, for anyone, once the add-on is shown in the shop of a published
   * edition (docs/specs/0003-catalog.md, A4): a hidden add-on's, an unpublished edition's and
   * another convention's file are unknown addresses. Checked and read as a merchandise picture
   * is: in a short transaction of the tenant the address named, then outside every transaction.
   */
  @Implement(contract.public.addOnFile)
  addOnFile() {
    return implement(contract.public.addOnFile).handler(async ({ input }) => {
      const { slug, fileId, variant } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(fileId)) throw notFound('file')
      const shown = await this.context
        .withTenant(tenant.id, () => this.addOns.shownPictureFile(tenant.id, fileId))
        .catch(suspendedAsNotFound('convention'))
      if (!shown) throw notFound('file')
      const file = await this.files
        .open(ADD_ON_PICTURE_KIND, shown.fileId, {
          variant,
          editionId: shown.editionId,
          tenantId: tenant.id,
        })
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: true })
    })
  }

  /**
   * The partners a published edition's page shows (docs/specs/0018-edition-partners.md, D1-D4):
   * the sections that show one, each with the partners it shows.
   */
  @Implement(contract.public.partners)
  partnerSections() {
    return implement(contract.public.partners).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        return this.partners.shown(edition.id)
      }),
    )
  }

  /** The questions a published edition's page shows (docs/specs/0019-edition-faq.md, D1-D2). */
  @Implement(contract.public.questions)
  shownQuestions() {
    return implement(contract.public.questions).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        return this.questions.shown(edition.id)
      }),
    )
  }

  /** The way to a published edition's venue (docs/specs/0021-edition-map.md, D1-D2). */
  @Implement(contract.public.gettingThere)
  gettingThere() {
    return implement(contract.public.gettingThere).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        return this.map.gettingThere(edition.id)
      }),
    )
  }

  /**
   * The logo of a partner, for anyone, once the partner is shown on a published edition's page
   * (docs/specs/0018-edition-partners.md, L4): a hidden partner's, an unpublished edition's and
   * another convention's file are unknown addresses. Checked and read as an add-on's picture is.
   */
  @Implement(contract.public.partnerFile)
  partnerFile() {
    return implement(contract.public.partnerFile).handler(async ({ input }) => {
      const { slug, fileId, variant } = input.params
      const tenant = await this.tenant(slug)
      if (!isUuid(fileId)) throw notFound('file')
      const shown = await this.context
        .withTenant(tenant.id, () => this.partners.shownLogoFile(tenant.id, fileId))
        .catch(suspendedAsNotFound('convention'))
      if (!shown) throw notFound('file')
      const file = await this.files
        .open(PARTNER_LOGO_KIND, shown.fileId, {
          variant,
          editionId: shown.editionId,
          tenantId: tenant.id,
        })
        .catch(suspendedAsNotFound('convention'))
      return this.files.answer(file, { forEveryone: true })
    })
  }

  @Implement(contract.public.editions)
  editions() {
    return implement(contract.public.editions).handler(({ input }) =>
      this.inConvention(input.params.slug, () => this.repository.editions()),
    )
  }

  @Implement(contract.public.activeEdition)
  activeEdition() {
    return implement(contract.public.activeEdition).handler(({ input }) =>
      this.inConvention(input.params.slug, () => this.repository.activeEdition()),
    )
  }

  /** A published edition, with what a shared link to its page and to its shop shows of its own. */
  @Implement(contract.public.edition)
  edition() {
    return implement(contract.public.edition).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        const previews = await this.linkPreviews.edition(edition.id)
        return { ...edition, linkPreview: previews.edition, shopLinkPreview: previews.shop }
      }),
    )
  }

  @Implement(contract.public.programItems)
  programItems() {
    return implement(contract.public.programItems).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        return this.repository.programItems(edition.id)
      }),
    )
  }

  @Implement(contract.public.programItem)
  programItem() {
    return implement(contract.public.programItem).handler(({ input }) =>
      this.inConvention(input.params.slug, async () => {
        const edition = await this.repository.edition(input.params.editionSlug)
        return this.repository.programItem(edition.id, input.params.programItemId)
      }),
    )
  }
}
