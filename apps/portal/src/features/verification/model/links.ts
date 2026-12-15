import { VERIFY_PATH } from '../../../shared/config/routes'
import { type PictureSourceValue } from '../../preview'
import { verificationPicture } from '../api/verification'

// The address of each page under a shop's verification link carries the token after its `#`, so
// that a reload stays under the link and an address copied from any of those pages opens it
// (docs/specs/0031-shop-verification-link.md, V9). A browser sends that part to no server, and
// router links drop it unless they are given it, so every link between these pages is built here.

/** The edition's page under the link. */
export const verifyPath = (token: string) => `${VERIFY_PATH}#${token}`

/** The shop under the link. */
export const verifyShopPath = (token: string) => `${VERIFY_PATH}/shop#${token}`

/** The checkout of a ticket type, `none` for merchandise alone, under the link. */
export const verifyCheckoutPath = (token: string, ticketType: string) =>
  `${VERIFY_PATH}/checkout?${new URLSearchParams({ ticketType }).toString()}#${token}`

/**
 * Where the pictures of the pages under the link are read: through the picture routes of the
 * link, with the token in the body of each request, never in an address.
 */
export const pictureSourceOf = (token: string): Extract<PictureSourceValue, { read: unknown }> => ({
  scope: ['shop-verification', token],
  read: (kind, { fileId, variant }) => verificationPicture(kind, token, fileId, variant),
})
