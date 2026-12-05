import { Controller } from '@nestjs/common'
import { contract, type LinkPreview, type LinkPreviewPage, shownLinkPreview } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { RequireTenant } from '../../common/decorators/require-tenant.decorator'
import { notFound } from '../../common/errors/api-error'
import { isUuid } from '../../common/uuid'
import { LogoRepository } from '../branding/logo.repository'
import { FilesService } from '../files/files.service'
import { CONVENTION_LINK_PREVIEW_KIND, EDITION_LINK_PREVIEW_KIND } from '../files/kinds'
import { ServesFile, TakesFile } from '../files/takes-file.decorator'
import { type EditionPage, LinkPreviewsRepository } from './link-previews.repository'

const kindOf = (page: LinkPreviewPage) =>
  page === 'convention' ? CONVENTION_LINK_PREVIEW_KIND : EDITION_LINK_PREVIEW_KIND

/**
 * The previews of the links to the convention's page, behind branding, to an edition's page,
 * behind the edition page, and to its shop, behind the tickets (docs/specs/0024-link-previews.md).
 * A picture is put and taken away with its file in the transaction of its route.
 */
@Controller()
export class LinkPreviewsController {
  constructor(
    private readonly previews: LinkPreviewsRepository,
    private readonly logos: LogoRepository,
    private readonly files: FilesService,
    private readonly context: TenantContextService,
  ) {}

  /**
   * A page's preview: what it has of its own, and what it shows in place of what it has not (L4,
   * L5): another page's description and picture, then the logo. Another page's is read whatever
   * the reader may change of it (P2).
   */
  private async preview(page: LinkPreviewPage, editionId?: string): Promise<LinkPreview> {
    const convention = await this.previews.convention()
    const edition = editionId ? await this.previews.edition(editionId) : undefined
    const pages = { convention, edition: edition?.edition, shop: edition?.shop }
    const shown = shownLinkPreview(page, { ...pages, [page]: undefined })
    // Another page than this one: never the shop, which no page falls back to.
    const from = shown.image?.from
    let image: LinkPreview['fallback']['image'] =
      shown.image && (from === 'edition' || from === 'convention')
        ? { fileId: shown.image.image.fileId, from }
        : null
    if (!image) {
      const logo = await this.logos.find()
      image = logo && { fileId: logo.fileId, from: 'logo' }
    }
    return { ...pages[page]!, fallback: { description: shown.description, image } }
  }

  /** Takes the picture of a page away, its file with it; answers whether it had one. */
  private async release(page: LinkPreviewPage, editionId?: string) {
    const fileId = await this.previews.clearImage(page, editionId)
    if (fileId) await this.files.release(kindOf(page), fileId, editionId)
    return fileId !== undefined
  }

  /**
   * The new picture takes the place of the old in one transaction: the old row and its file go,
   * the file just received is kept and pointed at. A rollback keeps the picture the page had.
   */
  private async putImage(page: LinkPreviewPage, editionId?: string) {
    await this.release(page, editionId)
    const kept = await this.files.keep(this.files.received(), editionId)
    await this.previews.setImage(page, editionId, kept.id)
    return this.preview(page, editionId)
  }

  private async removeImage(page: LinkPreviewPage, editionId?: string) {
    if (!(await this.release(page, editionId))) throw notFound('picture')
  }

  private async describe(
    page: LinkPreviewPage,
    editionId: string | undefined,
    text: string | null,
  ) {
    await this.previews.describe(page, editionId, text)
    return this.preview(page, editionId)
  }

  /**
   * The picture of an edition's page or shop for its orgs, of an unpublished edition too: what
   * they set up before anyone else sees it. Only a file one of `pages` of the edition points at is
   * read; the check runs in a short transaction of the tenant, and the storage is then read
   * outside every transaction. No cache keeps the answer.
   */
  private async file(
    params: { editionId: string; fileId: string; variant: string },
    pages: readonly EditionPage[],
  ) {
    const { editionId, fileId, variant } = params
    if (!isUuid(fileId)) throw notFound('file')
    const found = await this.context.withTenant(this.context.tenant().id, () =>
      this.previews.editionFile(editionId, fileId, pages),
    )
    if (!found) throw notFound('file')
    const file = await this.files.open(EDITION_LINK_PREVIEW_KIND, found, { variant, editionId })
    return this.files.answer(file, { forEveryone: false })
  }

  @Implement(contract.linkPreviews.convention.get)
  @RequireTenant('branding', 'read')
  conventionGet() {
    return implement(contract.linkPreviews.convention.get).handler(() => this.preview('convention'))
  }

  @Implement(contract.linkPreviews.convention.set)
  @RequireTenant('branding', 'write')
  conventionSet() {
    return implement(contract.linkPreviews.convention.set).handler(({ input }) =>
      this.describe('convention', undefined, input.body.description),
    )
  }

  @Implement(contract.linkPreviews.convention.putImage)
  @RequireTenant('branding', 'write')
  @TakesFile(CONVENTION_LINK_PREVIEW_KIND)
  conventionPutImage() {
    return implement(contract.linkPreviews.convention.putImage).handler(() =>
      this.putImage('convention'),
    )
  }

  @Implement(contract.linkPreviews.convention.removeImage)
  @RequireTenant('branding', 'write')
  conventionRemoveImage() {
    return implement(contract.linkPreviews.convention.removeImage).handler(() =>
      this.removeImage('convention'),
    )
  }

  @Implement(contract.linkPreviews.edition.get)
  @RequireEdition('editionPage', 'read')
  editionGet() {
    return implement(contract.linkPreviews.edition.get).handler(({ input }) =>
      this.preview('edition', input.params.editionId),
    )
  }

  @Implement(contract.linkPreviews.edition.set)
  @RequireEdition('editionPage', 'write')
  editionSet() {
    return implement(contract.linkPreviews.edition.set).handler(({ input }) =>
      this.describe('edition', input.params.editionId, input.body.description),
    )
  }

  @Implement(contract.linkPreviews.edition.putImage)
  @RequireEdition('editionPage', 'write')
  @TakesFile(EDITION_LINK_PREVIEW_KIND)
  editionPutImage() {
    return implement(contract.linkPreviews.edition.putImage).handler(({ input }) =>
      this.putImage('edition', input.params.editionId),
    )
  }

  @Implement(contract.linkPreviews.edition.removeImage)
  @RequireEdition('editionPage', 'write')
  editionRemoveImage() {
    return implement(contract.linkPreviews.edition.removeImage).handler(({ input }) =>
      this.removeImage('edition', input.params.editionId),
    )
  }

  @Implement(contract.linkPreviews.edition.file)
  @RequireEdition('editionPage', 'read')
  @ServesFile()
  editionFile() {
    return implement(contract.linkPreviews.edition.file).handler(({ input }) =>
      this.file(input.params, ['edition']),
    )
  }

  @Implement(contract.linkPreviews.shop.get)
  @RequireEdition('tickets', 'read')
  shopGet() {
    return implement(contract.linkPreviews.shop.get).handler(({ input }) =>
      this.preview('shop', input.params.editionId),
    )
  }

  @Implement(contract.linkPreviews.shop.set)
  @RequireEdition('tickets', 'write')
  shopSet() {
    return implement(contract.linkPreviews.shop.set).handler(({ input }) =>
      this.describe('shop', input.params.editionId, input.body.description),
    )
  }

  @Implement(contract.linkPreviews.shop.putImage)
  @RequireEdition('tickets', 'write')
  @TakesFile(EDITION_LINK_PREVIEW_KIND)
  shopPutImage() {
    return implement(contract.linkPreviews.shop.putImage).handler(({ input }) =>
      this.putImage('shop', input.params.editionId),
    )
  }

  @Implement(contract.linkPreviews.shop.removeImage)
  @RequireEdition('tickets', 'write')
  shopRemoveImage() {
    return implement(contract.linkPreviews.shop.removeImage).handler(({ input }) =>
      this.removeImage('shop', input.params.editionId),
    )
  }

  /** The shop serves the edition's page's picture too, which it shows in place of its own (P2). */
  @Implement(contract.linkPreviews.shop.file)
  @RequireEdition('tickets', 'read')
  @ServesFile()
  shopFile() {
    return implement(contract.linkPreviews.shop.file).handler(({ input }) =>
      this.file(input.params, ['shop', 'edition']),
    )
  }
}
