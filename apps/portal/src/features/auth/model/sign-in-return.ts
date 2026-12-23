import { matchPath } from 'react-router'
import { SIGNED_IN_HOME } from '../../../shared/config/routes'
import { authReturn } from './auth-return'
import { safeRedirect } from './redirect'

/**
 * The screens of signing in: they pass on the page they return to and are never one themselves.
 * `MfaGate` holds fewer of them back: only those that would start a second sign-in.
 */
const SIGN_IN_SCREENS = ['/login', '/register', '/forgot-password', '/auth/mfa']

/** Whether the router opens `path` at this address: in any letters, with a slash at its end or none. */
export const isAt = (path: string, pathname: string) => matchPath(path, pathname) !== null

/**
 * Where a sign-in started on `location` returns to: the page itself, so that whoever signs in goes
 * on where they were. What follows the `#` is left out, since it may be a token, which must not
 * reach a query; the page of an order link opens nothing without its own, so a sign-in there leads
 * to the account. The page of an email link returns to where its round trip started.
 */
export function signInReturnFor({
  pathname,
  search,
}: {
  pathname: string
  search: string
}): string {
  if (SIGN_IN_SCREENS.some((screen) => isAt(screen, pathname))) {
    return safeRedirect(new URLSearchParams(search).get('redirect'))
  }
  if (isAt('/auth/confirm', pathname)) return authReturn()
  if (isAt('/order', pathname)) return SIGNED_IN_HOME
  return safeRedirect(pathname + search)
}
