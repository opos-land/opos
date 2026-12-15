/**
 * The whole address of a verification link: the portal's `/verify` with the token after a `#`, so
 * that no server logs it. It is made of the origin of the portal's configured address alone, and
 * throws for one that is no address.
 */
export function verificationAddress(portalUrl: string, token: string): string {
  const address = new URL('/verify', portalUrl)
  address.hash = token
  return address.toString()
}
