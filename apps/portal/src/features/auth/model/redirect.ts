import { SIGNED_IN_HOME } from '../../../shared/config/routes'

/**
 * A path inside the portal to return to after sign-in; anything else, an address on another
 * origin or one the browser cannot read included, goes to the signed-in start page.
 */
export function safeRedirect(value: string | null | undefined): string {
  if (!value?.startsWith('/')) return SIGNED_IN_HOME
  // Resolved the way the browser resolves it: tabs and newlines dropped, a backslash read as a
  // slash, so '/\t/evil.test' is the other origin it would open.
  const { origin } = window.location
  // Not `URL.parse`, which an older phone's browser does not have.
  let url: URL
  try {
    url = new URL(value, origin)
  } catch {
    return SIGNED_IN_HOME
  }
  // Dot segments collapse during resolution: '/.//evil.test' resolves to '//evil.test', which a
  // link renders as another origin.
  if (url.origin !== origin || url.pathname.startsWith('//')) return SIGNED_IN_HOME
  return `${url.pathname}${url.search}${url.hash}`
}

/** A path with the page to return to once the visitor has signed in. */
export const withRedirect = (
  path: '/login' | '/register' | '/forgot-password',
  returnTo: string,
) => (returnTo === SIGNED_IN_HOME ? path : `${path}?redirect=${encodeURIComponent(returnTo)}`)

export const loginPath = (returnTo: string) => withRedirect('/login', returnTo)

export const registerPath = (returnTo: string) => withRedirect('/register', returnTo)
