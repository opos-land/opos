import {
  type AvatarVariant,
  DOCUMENT_TYPES,
  FILE_TYPES,
  type FileType,
  LINK_PREVIEW_IMAGE,
  LINK_PREVIEW_IMAGE_TYPES,
  type LinkPreviewVariant,
  LOGO_TYPES,
  type LogoVariant,
  MAX_DOCUMENT_SIZE,
  MAX_FILE_SIZE,
  MAX_LINK_PREVIEW_IMAGE_SIZE,
  MAX_LOGO_SIZE,
  MAX_MERCHANDISE_IMAGE_SIZE,
  MAX_PROFILE_AVATAR_SIZE,
  MERCHANDISE_IMAGE_TYPES,
  type MerchandiseImageVariant,
  MAX_PARTNER_LOGO_SIZE,
  PARTNER_LOGO_TYPES,
  type PartnerSize,
  PROFILE_AVATAR_TYPES,
} from '@opos/contract'
import {
  accountAvatars,
  addOnPictures,
  editionDocumentVersions,
  editionLinkPreviewImages,
  merchandiseItemPictures,
  merchandiseSizeCharts,
  partnerLogos,
  tenantLinkPreviewImages,
  tenantLogos,
} from '@opos/db'
import { type AnyPgColumn } from 'drizzle-orm/pg-core'

/** Who a file belongs to: the short list the core holds (docs/specs/0012-file-storage.md, D1). */
export type FileOwner = 'account' | 'convention' | 'edition'

/** A size a feature shows an image in (docs/specs/0013-image-variants.md, V1). */
export interface VariantDeclaration {
  /** The box, in pixels. */
  width: number
  height: number
  /** Fitted inside the box, or cropped from the middle to fill it. */
  fit: 'inside' | 'cover'
  /**
   * WebP unless it says JPEG, for a reader that takes no WebP: the place a link is shared in
   * (docs/adr/0150-serve-the-picture-of-a-shared-link-as-jpeg.md).
   */
  format?: 'webp' | 'jpeg'
  /** Made with the upload, for a size a page shows first; else made by its first read. */
  withUpload?: boolean
}

/** A kind of file a feature takes, declared in its spec and registered here. */
export interface FileKind {
  /** Lowercase words joined by hyphens; it names the kind in the file's row. */
  name: string
  owner: FileOwner
  /** Among the types the storage keeps. */
  types: readonly FileType[]
  /** In bytes, below the storage's own 15 MB. */
  maxSize?: number
  /** The column of the feature's own table that points at the file: what the file is kept for. */
  pointer: AnyPgColumn
  /** Its variants, by name, when it takes images. */
  variants?: Readonly<Record<string, VariantDeclaration>>
  /** The least width and height of an image it takes, upright; a smaller one is refused. */
  minImage?: { width: number; height: number }
}

export const MAX_VARIANTS = 8
/** The longer side of a master, and the largest box of a variant. */
export const MAX_IMAGE_SIDE = 4096
/** The names the storage gives its own objects, which no variant takes. */
export const OBJECT_NAMES = ['file', 'master', 'upload'] as const

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const isImageType = (type: FileType) => type !== 'application/pdf'

/** Checks every declaration and holds the kinds by name; a wrong one stops the API on start. */
export function defineKinds(kinds: readonly FileKind[]): ReadonlyMap<string, FileKind> {
  const byName = new Map<string, FileKind>()
  for (const kind of kinds) {
    const fail = (why: string): never => {
      throw new Error(`The kind of file ${kind.name}: ${why}`)
    }
    if (!NAME.test(kind.name)) fail('its name is not lowercase words joined by hyphens')
    if (byName.has(kind.name)) fail('another kind has its name')
    if (kind.types.length === 0) fail('it takes no type')
    for (const type of kind.types) {
      if (!FILE_TYPES.includes(type)) fail(`the storage does not keep ${type}`)
    }
    if (kind.maxSize !== undefined && !(kind.maxSize > 0 && kind.maxSize <= MAX_FILE_SIZE)) {
      fail('its limit is not between 1 byte and 15 MB')
    }
    const variants = Object.entries(kind.variants ?? {})
    const images = kind.types.some(isImageType)
    if (!images && variants.length > 0) fail('it takes no image, so it has no variants')
    if (images && variants.length === 0) fail('it takes images, so it declares their variants')
    if (variants.length > MAX_VARIANTS) fail(`it has more than ${MAX_VARIANTS} variants`)
    const isSide = (side: number) => Number.isInteger(side) && side >= 1 && side <= MAX_IMAGE_SIDE
    for (const [name, variant] of variants) {
      if (!NAME.test(name) || (OBJECT_NAMES as readonly string[]).includes(name)) {
        fail(`its variant ${name} has a name the storage cannot give it`)
      }
      if (!isSide(variant.width) || !isSide(variant.height)) {
        fail(`its variant ${name} is not between 1 and ${MAX_IMAGE_SIDE} pixels a side`)
      }
    }
    if (kind.minImage) {
      if (!images) fail('it takes no image, so it asks no least size')
      if (!isSide(kind.minImage.width) || !isSide(kind.minImage.height)) {
        fail(`its least size is not between 1 and ${MAX_IMAGE_SIDE} pixels a side`)
      }
    }
    byName.set(kind.name, kind)
  }
  return byName
}

/**
 * The sizes of a merchandise picture and of a size chart (docs/specs/0003-catalog.md): small in
 * the shop's listing and the cart, which a page shows first, large on an item's page and for a
 * size chart.
 */
const merchandiseVariants = {
  small: { width: 600, height: 600, fit: 'inside', withUpload: true },
  large: { width: 2000, height: 2000, fit: 'inside' },
} satisfies Record<MerchandiseImageVariant, VariantDeclaration>

/**
 * The size of the picture of a shared link (docs/specs/0024-link-previews.md, I2): cropped to the
 * box a link's preview shows, as JPEG, which every place a link is shared in reads.
 */
const linkPreviewVariants = {
  large: { ...LINK_PREVIEW_IMAGE, fit: 'cover', format: 'jpeg', withUpload: true },
} satisfies Record<LinkPreviewVariant, VariantDeclaration>

/**
 * The kinds the features declared. A feature that starts to take files adds its kind here and a
 * column to a table of its own; the storage does not change with it.
 */
export const FILE_KINDS: readonly FileKind[] = [
  // A convention's logo (docs/specs/0014-edition-list-and-edition-page.md): small in a row of the
  // list of editions, which a page shows first, and large on the convention's and an edition's
  // page; as JPEG in the preview of a shared link with no picture of its own
  // (docs/specs/0024-link-previews.md, L5).
  {
    name: 'convention-logo',
    owner: 'convention',
    types: LOGO_TYPES,
    maxSize: MAX_LOGO_SIZE,
    pointer: tenantLogos.fileId,
    variants: {
      small: { width: 96, height: 96, fit: 'inside', withUpload: true },
      large: { width: 320, height: 320, fit: 'inside' },
      preview: { width: 600, height: 600, fit: 'inside', format: 'jpeg' },
    } satisfies Record<LogoVariant, VariantDeclaration>,
  },
  // The picture of the preview of a link to the convention's page, and to an edition's page or its
  // shop (docs/specs/0024-link-previews.md, I1): for everyone, the convention's at once and an
  // edition's once the edition is published.
  {
    name: 'convention-link-preview',
    owner: 'convention',
    types: LINK_PREVIEW_IMAGE_TYPES,
    maxSize: MAX_LINK_PREVIEW_IMAGE_SIZE,
    pointer: tenantLinkPreviewImages.fileId,
    minImage: LINK_PREVIEW_IMAGE,
    variants: linkPreviewVariants,
  },
  {
    name: 'edition-link-preview',
    owner: 'edition',
    types: LINK_PREVIEW_IMAGE_TYPES,
    maxSize: MAX_LINK_PREVIEW_IMAGE_SIZE,
    pointer: editionLinkPreviewImages.fileId,
    minImage: LINK_PREVIEW_IMAGE,
    variants: linkPreviewVariants,
  },
  // A version of an edition's legal document (docs/specs/0002-shop-setup.md): a PDF published
  // once, which anyone downloads by the version's address.
  {
    name: 'edition-document',
    owner: 'edition',
    types: DOCUMENT_TYPES,
    maxSize: MAX_DOCUMENT_SIZE,
    pointer: editionDocumentVersions.fileId,
  },
  // A picture of a merchandise item and the size chart of one of its values: an edition's images,
  // for everyone once their item is shown in the shop.
  {
    name: 'merchandise-picture',
    owner: 'edition',
    types: MERCHANDISE_IMAGE_TYPES,
    maxSize: MAX_MERCHANDISE_IMAGE_SIZE,
    pointer: merchandiseItemPictures.fileId,
    variants: merchandiseVariants,
  },
  {
    name: 'merchandise-size-chart',
    owner: 'edition',
    types: MERCHANDISE_IMAGE_TYPES,
    maxSize: MAX_MERCHANDISE_IMAGE_SIZE,
    pointer: merchandiseSizeCharts.fileId,
    variants: merchandiseVariants,
  },
  // The picture of an add-on (docs/specs/0003-catalog.md, A4): an edition's image in the sizes of
  // a merchandise picture, for everyone once its add-on is shown in the shop.
  {
    name: 'add-on-picture',
    owner: 'edition',
    types: MERCHANDISE_IMAGE_TYPES,
    maxSize: MAX_MERCHANDISE_IMAGE_SIZE,
    pointer: addOnPictures.fileId,
    variants: merchandiseVariants,
  },
  // A partner's logo (docs/specs/0018-edition-partners.md, L1): an edition's image, for everyone
  // once its partner is shown on a published edition's page, in the size of each partner, drawn
  // at twice its box; small also in the panel's list, so it is made with the upload.
  {
    name: 'partner-logo',
    owner: 'edition',
    types: PARTNER_LOGO_TYPES,
    maxSize: MAX_PARTNER_LOGO_SIZE,
    pointer: partnerLogos.fileId,
    variants: {
      small: { width: 280, height: 210, fit: 'inside', withUpload: true },
      medium: { width: 400, height: 300, fit: 'inside' },
      large: { width: 640, height: 480, fit: 'inside' },
    } satisfies Record<PartnerSize, VariantDeclaration>,
  },
  // An account's avatar (docs/specs/0016-public-profile.md): for everyone from its upload, a
  // square cut from the middle of the picture; large on a profile's page, which a page shows
  // first, small in a list.
  {
    name: 'profile-avatar',
    owner: 'account',
    types: PROFILE_AVATAR_TYPES,
    maxSize: MAX_PROFILE_AVATAR_SIZE,
    pointer: accountAvatars.fileId,
    variants: {
      large: { width: 320, height: 320, fit: 'cover', withUpload: true },
      small: { width: 96, height: 96, fit: 'cover' },
    } satisfies Record<AvatarVariant, VariantDeclaration>,
  },
]

/** The kind of a convention's logo. */
export const LOGO_KIND = 'convention-logo'

/** The kinds of the picture of a shared link's preview: the convention's page's and an edition's. */
export const CONVENTION_LINK_PREVIEW_KIND = 'convention-link-preview'
export const EDITION_LINK_PREVIEW_KIND = 'edition-link-preview'

/** The kind of a version of an edition's legal document. */
export const DOCUMENT_KIND = 'edition-document'

/** The kinds of a picture of a merchandise item and of the size chart of one of its values. */
export const PICTURE_KIND = 'merchandise-picture'
export const SIZE_CHART_KIND = 'merchandise-size-chart'

/** The kind of the picture of an add-on. */
export const ADD_ON_PICTURE_KIND = 'add-on-picture'

/** The kind of a partner's logo. */
export const PARTNER_LOGO_KIND = 'partner-logo'

/** The kind of an account's avatar. */
export const AVATAR_KIND = 'profile-avatar'
