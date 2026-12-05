import { type I18n } from '@lingui/core'
import { type LinkPreview, type LinkPreviewPage } from '@opos/contract'
import {
  type LinkPreviewConvention,
  type LinkPreviewEdition,
  linkPreviewText,
} from '@opos/i18n/link-previews'

// The preview of a shared link as the panel draws it (docs/specs/0024-link-previews.md, N2): the
// title, the description and the picture the portal's head writes for the page, by the same rules.

/** Where the card reads a picture: an address anyone reads, or a route of the edition's orgs. */
export type PictureSource =
  { at: 'url'; url: string } | { at: 'edition' | 'shop'; editionId: string; fileId: string }

/** A picture of the card: across it, or small beside its text, as a logo is (L6). */
export interface CardPicture {
  large: boolean
  source: PictureSource
}

interface Place {
  apiUrl: string
  tenantSlug: string
  /** The edition of an edition's page or its shop. */
  editionId?: string
}

const publicFile = ({ apiUrl, tenantSlug }: Place, kind: string, fileId: string, variant: string) =>
  [apiUrl.replace(/\/+$/, ''), 'public', 'tenants', tenantSlug, kind, fileId, variant]
    .map((part, index) => (index === 0 ? part : encodeURIComponent(part)))
    .join('/')

/**
 * The picture a page's link shows (L5): its own, the page's it falls back to, or the logo, small.
 * The convention's picture and the logo are read where anyone reads them; an edition's through the
 * route of the page, whose orgs read it before the edition is published, the shop's serving the
 * edition's page's too.
 */
export function cardPicture(
  page: LinkPreviewPage,
  preview: LinkPreview,
  place: Place,
): CardPicture | null {
  const ofEdition = (fileId: string): PictureSource => ({
    at: page === 'shop' ? 'shop' : 'edition',
    editionId: place.editionId ?? '',
    fileId,
  })
  const card = (fileId: string): PictureSource => ({
    at: 'url',
    url: publicFile(place, 'link-preview-files', fileId, 'large'),
  })
  if (preview.image) {
    const { fileId } = preview.image
    return { large: true, source: page === 'convention' ? card(fileId) : ofEdition(fileId) }
  }
  const fallback = preview.fallback.image
  if (!fallback) return null
  if (fallback.from === 'logo') {
    return {
      large: false,
      source: { at: 'url', url: publicFile(place, 'logo-files', fallback.fileId, 'preview') },
    }
  }
  return {
    large: true,
    source: fallback.from === 'convention' ? card(fallback.fileId) : ofEdition(fallback.fileId),
  }
}

/**
 * The title and the description a page's link shows, in the language of `i18n` (L2, L4): the
 * description as it is typed, else the one the page shows in its place, else the page's own words.
 */
export function cardText(
  i18n: I18n,
  page: LinkPreviewPage,
  convention: LinkPreviewConvention,
  edition: LinkPreviewEdition | undefined,
  typed: string,
  preview: LinkPreview,
) {
  const text =
    page !== 'convention' && edition
      ? linkPreviewText(i18n, { page, convention, edition })
      : linkPreviewText(i18n, { page: 'convention', convention })
  return {
    title: text.parts.join(' · '),
    description: typed.trim() || preview.fallback.description || text.description,
  }
}
