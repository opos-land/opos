import { Injectable } from '@nestjs/common'
import { type LinkPreviewPage, type OwnLinkPreview } from '@opos/contract'
import {
  editionLinkPreviewImages,
  editions,
  editionShops,
  tenantLinkPreviewImages,
  tenants,
} from '@opos/db'
import { and, eq, inArray } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'

/** A page of an edition whose link has a preview of its own. */
export type EditionPage = Exclude<LinkPreviewPage, 'convention'>

/** A file a public address may name: the convention's page's picture, or a published edition's. */
export type PublicPicture = { fileId: string; editionId: string | null }

const own = (description: string | null, fileId: string | null | undefined): OwnLinkPreview => ({
  description,
  image: fileId ? { fileId } : null,
})

/**
 * What the pages of the tenant in context have of their own in the previews of their links
 * (docs/specs/0024-link-previews.md): the description in a column of the page's row, the picture in
 * a row of its own. RLS keeps every query inside the tenant, and the queries name the tenant or the
 * edition of the path themselves too, since what they answer decides which file anyone may read.
 */
@Injectable()
export class LinkPreviewsRepository {
  constructor(private readonly context: TenantContextService) {}

  private tenantId() {
    return this.context.tenant().id
  }

  /** What the convention's page has of its own. */
  async convention(tenantId = this.tenantId()): Promise<OwnLinkPreview> {
    const [row] = await this.context
      .tx()
      .select({
        description: tenants.linkPreviewDescription,
        fileId: tenantLinkPreviewImages.fileId,
      })
      .from(tenants)
      .leftJoin(tenantLinkPreviewImages, eq(tenantLinkPreviewImages.tenantId, tenants.id))
      .where(eq(tenants.id, tenantId))
    return own(row?.description ?? null, row?.fileId)
  }

  /** What an edition's page and its shop have of their own. */
  async edition(editionId: string): Promise<Record<EditionPage, OwnLinkPreview>> {
    const tx = this.context.tx()
    const [row] = await tx
      .select({
        edition: editions.linkPreviewDescription,
        shop: editionShops.linkPreviewDescription,
      })
      .from(editions)
      .leftJoin(editionShops, eq(editionShops.editionId, editions.id))
      .where(eq(editions.id, editionId))
    const pictures = await tx
      .select({ page: editionLinkPreviewImages.page, fileId: editionLinkPreviewImages.fileId })
      .from(editionLinkPreviewImages)
      .where(eq(editionLinkPreviewImages.editionId, editionId))
    const pictureOf = (page: EditionPage) => pictures.find((picture) => picture.page === page)
    return {
      edition: own(row?.edition ?? null, pictureOf('edition')?.fileId),
      shop: own(row?.shop ?? null, pictureOf('shop')?.fileId),
    }
  }

  /** Sets or clears the description of a page; the shop's adds the shop's row the edition lacks. */
  async describe(page: LinkPreviewPage, editionId: string | undefined, description: string | null) {
    const tx = this.context.tx()
    const linkPreviewDescription = description
    if (page === 'convention') {
      await tx
        .update(tenants)
        .set({ linkPreviewDescription })
        .where(eq(tenants.id, this.tenantId()))
    } else if (page === 'edition') {
      await tx
        .update(editions)
        .set({ linkPreviewDescription })
        .where(and(eq(editions.tenantId, this.tenantId()), eq(editions.id, editionId!)))
    } else {
      await tx
        .insert(editionShops)
        .values({ tenantId: this.tenantId(), editionId: editionId!, linkPreviewDescription })
        .onConflictDoUpdate({ target: editionShops.editionId, set: { linkPreviewDescription } })
    }
  }

  /** Takes away the picture of a page; answers its file, for the caller to release, or none. */
  async clearImage(page: LinkPreviewPage, editionId?: string): Promise<string | undefined> {
    const tx = this.context.tx()
    const [gone] =
      page === 'convention'
        ? await tx
            .delete(tenantLinkPreviewImages)
            .where(eq(tenantLinkPreviewImages.tenantId, this.tenantId()))
            .returning({ fileId: tenantLinkPreviewImages.fileId })
        : await tx
            .delete(editionLinkPreviewImages)
            .where(
              and(
                eq(editionLinkPreviewImages.editionId, editionId!),
                eq(editionLinkPreviewImages.page, page),
              ),
            )
            .returning({ fileId: editionLinkPreviewImages.fileId })
    return gone?.fileId
  }

  /** Points a page that has no picture at a file just kept. */
  async setImage(page: LinkPreviewPage, editionId: string | undefined, fileId: string) {
    const tx = this.context.tx()
    const tenantId = this.tenantId()
    if (page === 'convention') {
      await tx.insert(tenantLinkPreviewImages).values({ tenantId, fileId })
    } else {
      await tx
        .insert(editionLinkPreviewImages)
        .values({ tenantId, editionId: editionId!, page, fileId })
    }
  }

  /**
   * The file of the picture of one of `pages` of the edition. Anything else is no file of the
   * route. The identifier is the one the row holds: a uuid reads the same in either case, and the
   * bucket's keys do not.
   */
  async editionFile(
    editionId: string,
    fileId: string,
    pages: readonly EditionPage[],
  ): Promise<string | undefined> {
    const [picture] = await this.context
      .tx()
      .select({ fileId: editionLinkPreviewImages.fileId })
      .from(editionLinkPreviewImages)
      .where(
        and(
          eq(editionLinkPreviewImages.editionId, editionId),
          eq(editionLinkPreviewImages.fileId, fileId),
          inArray(editionLinkPreviewImages.page, pages),
        ),
      )
    return picture?.fileId
  }

  /**
   * A picture anyone may read, by its file (I5): the convention's page's, or that of the page or
   * the shop of a published edition. Answers which edition holds it, or none for the convention's.
   */
  async publicFile(tenantId: string, fileId: string): Promise<PublicPicture | undefined> {
    const tx = this.context.tx()
    const [convention] = await tx
      .select({ fileId: tenantLinkPreviewImages.fileId })
      .from(tenantLinkPreviewImages)
      .where(
        and(
          eq(tenantLinkPreviewImages.tenantId, tenantId),
          eq(tenantLinkPreviewImages.fileId, fileId),
        ),
      )
    if (convention) return { fileId: convention.fileId, editionId: null }
    const [edition] = await tx
      .select({
        fileId: editionLinkPreviewImages.fileId,
        editionId: editionLinkPreviewImages.editionId,
      })
      .from(editionLinkPreviewImages)
      .innerJoin(editions, eq(editions.id, editionLinkPreviewImages.editionId))
      .where(
        and(
          eq(editionLinkPreviewImages.tenantId, tenantId),
          eq(editionLinkPreviewImages.fileId, fileId),
          eq(editions.isPublished, true),
        ),
      )
    return edition
  }
}
