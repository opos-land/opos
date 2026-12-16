import { z } from 'zod'
import { tenantRoute, uuid, textId } from './common'
import { type FileType, uploadedFileSchema } from './files'
import { plainLine } from './text'

// The previews of shared links (docs/specs/0024-link-previews.md): what a link to the convention's
// page, an edition's page or its shop shows where it is shared, a description and a picture each
// page may have of its own.

/** The pages whose link has a preview of its own. */
export const LINK_PREVIEW_PAGES = ['convention', 'edition', 'shop'] as const

export type LinkPreviewPage = (typeof LINK_PREVIEW_PAGES)[number]

/** The types a picture is taken in: images alone, among those the storage keeps. */
export const LINK_PREVIEW_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const satisfies readonly FileType[]

/** The largest picture, in bytes. */
export const MAX_LINK_PREVIEW_IMAGE_SIZE = 5 * 1024 * 1024

/** The box a picture is cropped to, and the least size it is taken in (I1, I2). */
export const LINK_PREVIEW_IMAGE = { width: 1200, height: 630 } as const

/** The one size a picture is served in, as JPEG. */
export const LINK_PREVIEW_VARIANTS = ['large'] as const

export type LinkPreviewVariant = (typeof LINK_PREVIEW_VARIANTS)[number]

export const MAX_LINK_PREVIEW_DESCRIPTION = 200

/** A picture, by its file: its size is that of its variant. */
export const linkPreviewImageSchema = z.object({ fileId: uuid() })

export type LinkPreviewImage = z.infer<typeof linkPreviewImageSchema>

/** What a page has of its own, as the public reads answer it too. */
export const ownLinkPreviewSchema = z.object({
  description: z.string().nullable(),
  image: linkPreviewImageSchema.nullable(),
})

export type OwnLinkPreview = z.infer<typeof ownLinkPreviewSchema>

/** Whose picture a page shows in place of one of its own: another page's, or the logo. */
export const LINK_PREVIEW_FALLBACK_SOURCES = ['edition', 'convention', 'logo'] as const

/**
 * A page's preview as its orgs read it: what it has of its own, and what it shows in place of what
 * it has not (L4, L5, P2). The description is another page's, or none when the page words its own;
 * the picture is another page's, or the convention's logo, saying whose it is.
 */
export const linkPreviewSchema = ownLinkPreviewSchema.extend({
  fallback: z.object({
    description: z.string().nullable(),
    image: z.object({ fileId: uuid(), from: z.enum(LINK_PREVIEW_FALLBACK_SOURCES) }).nullable(),
  }),
})

export type LinkPreview = z.infer<typeof linkPreviewSchema>

export const setLinkPreviewSchema = z.strictObject({
  description: plainLine(MAX_LINK_PREVIEW_DESCRIPTION).nullable(),
})

export type SetLinkPreview = z.infer<typeof setLinkPreviewSchema>

export const putLinkPreviewImageSchema = z.strictObject({ file: uploadedFileSchema })

/** The pages a page takes a description from, its own first (L4). */
const DESCRIPTION_FROM: Record<LinkPreviewPage, readonly LinkPreviewPage[]> = {
  convention: ['convention'],
  edition: ['edition'],
  shop: ['shop', 'edition'],
}

/** The pages a page takes a picture from, its own first (L5); the logo comes after them all. */
const IMAGE_FROM: Record<LinkPreviewPage, readonly LinkPreviewPage[]> = {
  convention: ['convention'],
  edition: ['edition', 'convention'],
  shop: ['shop', 'edition', 'convention'],
}

/**
 * The description and the picture a page shows, from what each page has of its own (L4, L5): those
 * of the first page that has one, or none, the page then wording its own description and showing
 * the logo. A page left out of `pages` counts as having nothing.
 */
export function shownLinkPreview<Image>(
  page: LinkPreviewPage,
  pages: Partial<
    Record<LinkPreviewPage, { description: string | null; image: Image | null } | undefined>
  >,
) {
  const description =
    DESCRIPTION_FROM[page].map((from) => pages[from]?.description).find(Boolean) ?? null
  const from = IMAGE_FROM[page].find((candidate) => pages[candidate]?.image)
  return { description, image: from ? { from, image: pages[from]!.image! } : null }
}

const edition = z.object({ params: z.object({ editionId: textId() }) })
const editionFile = z.object({
  params: z.object({ editionId: textId(), fileId: textId(), variant: z.string() }),
})
const fileAnswer = z.object({
  headers: z.record(z.string(), z.string()),
  body: z.instanceof(Blob),
})
const takesImage = { takesFile: { maxSize: MAX_LINK_PREVIEW_IMAGE_SIZE } }

export const linkPreviewsContract = {
  convention: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/link-preview',
        summary: "The preview of a link to the convention's page; needs branding>=read",
      })
      .output(linkPreviewSchema),
    set: tenantRoute
      .route({
        method: 'PUT',
        path: '/link-preview',
        summary: "Set or clear the description of the convention's page; needs branding=write",
      })
      .input(z.object({ body: setLinkPreviewSchema }))
      .output(linkPreviewSchema),
    putImage: tenantRoute
      .meta(takesImage)
      .route({
        method: 'PUT',
        path: '/link-preview/image',
        summary:
          "Set the picture of the convention's page, in place of the one it had; needs branding=write",
      })
      .input(z.object({ body: putLinkPreviewImageSchema }))
      .output(linkPreviewSchema),
    removeImage: tenantRoute.route({
      method: 'DELETE',
      path: '/link-preview/image',
      successStatus: 204,
      summary:
        "Remove the picture of the convention's page, its file with it; needs branding=write",
    }),
  },
  edition: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/editions/{editionId}/link-preview',
        summary: "The preview of a link to the edition's page; needs editionPage>=read",
      })
      .input(edition)
      .output(linkPreviewSchema),
    set: tenantRoute
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/link-preview',
        summary: "Set or clear the description of the edition's page; needs editionPage=write",
      })
      .input(edition.extend({ body: setLinkPreviewSchema }))
      .output(linkPreviewSchema),
    putImage: tenantRoute
      .meta(takesImage)
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/link-preview/image',
        summary:
          "Set the picture of the edition's page, in place of the one it had; needs editionPage=write",
      })
      .input(edition.extend({ body: putLinkPreviewImageSchema }))
      .output(linkPreviewSchema),
    removeImage: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/link-preview/image',
        successStatus: 204,
        summary:
          "Remove the picture of the edition's page, its file with it; needs editionPage=write",
      })
      .input(edition),
    file: tenantRoute
      .meta({ servesFile: true })
      .route({
        method: 'GET',
        path: '/editions/{editionId}/link-preview-files/{fileId}/{variant}',
        outputStructure: 'detailed',
        summary:
          "The picture of the edition's page, of an unpublished edition too; needs editionPage>=read",
      })
      .input(editionFile)
      .output(fileAnswer),
  },
  shop: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/editions/{editionId}/shop/link-preview',
        summary: "The preview of a link to the edition's shop; needs tickets>=read",
      })
      .input(edition)
      .output(linkPreviewSchema),
    set: tenantRoute
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/shop/link-preview',
        summary: "Set or clear the description of the edition's shop; needs tickets=write",
      })
      .input(edition.extend({ body: setLinkPreviewSchema }))
      .output(linkPreviewSchema),
    putImage: tenantRoute
      .meta(takesImage)
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/shop/link-preview/image',
        summary:
          "Set the picture of the edition's shop, in place of the one it had; needs tickets=write",
      })
      .input(edition.extend({ body: putLinkPreviewImageSchema }))
      .output(linkPreviewSchema),
    removeImage: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/shop/link-preview/image',
        successStatus: 204,
        summary: "Remove the picture of the edition's shop, its file with it; needs tickets=write",
      })
      .input(edition),
    file: tenantRoute
      .meta({ servesFile: true })
      .route({
        method: 'GET',
        path: '/editions/{editionId}/shop/link-preview-files/{fileId}/{variant}',
        outputStructure: 'detailed',
        summary:
          "The picture of the edition's shop, or of the edition's page it shows in its place; needs tickets>=read",
      })
      .input(editionFile)
      .output(fileAnswer),
  },
}
