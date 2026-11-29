import { Controller } from '@nestjs/common'
import { contract, editionListPlace } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { notFound, suspendedAsNotFound } from '../../common/errors/api-error'
import { isUuid } from '../../common/uuid'
import { LogoRepository } from '../branding/logo.repository'
import { AddOnsRepository } from '../catalog/add-ons.repository'
import { MerchandiseRepository } from '../catalog/merchandise.repository'
import { FilesService } from '../files/files.service'
import { ADD_ON_PICTURE_KIND, DOCUMENT_KIND, LOGO_KIND } from '../files/kinds'
import { DocumentsRepository } from '../shop/documents.repository'
import { PublicConvention } from './public-convention'
import { PublicRepository } from './public.repository'
import { TicketSalesMemory } from './ticket-sales-memory'

// Without sign-in and without X-Tenant-Slug: the address names the tenant, and each request opens
// its context with withTenant.
@Controller()
export class PublicController {
  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    private readonly convention: PublicConvention,
    private readonly repository: PublicRepository,
    private readonly logos: LogoRepository,
    private readonly files: FilesService,
    private readonly documents: DocumentsRepository,
    private readonly merchandise: MerchandiseRepository,
    private readonly addOns: AddOnsRepository,
    private readonly ticketSales: TicketSalesMemory,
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
      const logo = await this.context
        .withTenant(id, () => this.logos.find(id))
        .catch(suspendedAsNotFound('convention'))
      return { name, defaultLocale, timezone, logo }
    })
  }

  /**
   * The list of editions on the portal's home page, read across conventions. A coming edition
   * says where its ticket sales stand, from the memory of the list, which reads them in its
   * tenant's transaction at most once in five minutes; null where they could not be read. An edition
   * whose convention was suspended meanwhile leaves the page. A full page
   * names the place of its last row, by the moment its part is ordered by, for the next one to
   * continue from.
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
      // A coming edition's sales come from the memory of the list, read at most once in five
      // minutes in its tenant's transaction; one whose tenant was suspended meanwhile is left out.
      const sales =
        period === 'past'
          ? new Map<string, null>()
          : await this.ticketSales.of(listed.map(({ id, tenantId }) => ({ id, tenantId })))
      const editions = listed.flatMap(({ tenantId: _tenant, ...edition }) => {
        if (period === 'past') return [{ ...edition, ticketSales: null }]
        return sales.has(edition.id)
          ? [{ ...edition, ticketSales: sales.get(edition.id) ?? null }]
          : []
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

  @Implement(contract.public.edition)
  edition() {
    return implement(contract.public.edition).handler(({ input }) =>
      this.inConvention(input.params.slug, () => this.repository.edition(input.params.editionSlug)),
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
