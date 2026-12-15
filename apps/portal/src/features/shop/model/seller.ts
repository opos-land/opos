import { SELLER_DOCUMENT_KINDS, type ShopDocument } from '@opos/contract'

/**
 * The seller's address on one line, as the seller band sets it: the lines the convention wrote,
 * joined by commas (docs/specs/0029-seller-details-on-the-shops-pages.md, R9).
 */
export const addressOnOneLine = (address: string) =>
  address
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(', ')

/**
 * The documents the seller band links: the shop terms and the privacy policy among those the shop
 * links, in their order (docs/specs/0029-seller-details-on-the-shops-pages.md, R11).
 */
export const bandDocuments = <T extends Pick<ShopDocument, 'kind'>>(documents: readonly T[]) =>
  documents.filter((document) =>
    (SELLER_DOCUMENT_KINDS as readonly string[]).includes(document.kind),
  )
