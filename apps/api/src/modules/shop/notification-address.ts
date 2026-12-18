/**
 * The address a provider that sends every notification of an account to one address is told to
 * use, under the API's own (docs/specs/0032-stripe.md, A1). It follows the API's path; a query or
 * a fragment of the API's address is left out, as one would hold the rest of the address.
 */
export function notificationAddress(apiUrl: string, provider: string): string {
  const url = new URL(apiUrl)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/payments/${provider}/notifications`
  url.search = ''
  url.hash = ''
  return url.toString()
}
