import { accountApi } from '../../../shared/lib/api'

// What the holder of a shop's verification link asks of the API
// (docs/specs/0030-shop-verification-link.md). The token goes in the body of every request: no
// address of the API carries it.

/** What the link opens: the edition's page, its shop and the offer, or not found. */
export const openVerification = (token: string) =>
  accountApi.shopVerification.open.call({ body: { token } })

/** A picture of the link's edition, as a blob, read with the token. */
export function verificationPicture(
  kind: 'merchandise' | 'add-on' | 'partner',
  token: string,
  fileId: string,
  variant: string,
) {
  const input = { params: { fileId, variant }, body: { token } }
  if (kind === 'merchandise') return accountApi.shopVerification.merchandiseFile.call(input)
  if (kind === 'add-on') return accountApi.shopVerification.addOnFile.call(input)
  return accountApi.shopVerification.partnerFile.call(input)
}
