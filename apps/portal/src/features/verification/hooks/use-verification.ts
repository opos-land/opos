import { type OpenedShopVerification } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { isNotFound } from '../../../shared/lib/errors'
import { tokenFromHash } from '../../shop'
import { openVerification } from '../api/verification'

/** What a page under a verification link has of the link. */
export type Verification =
  | { status: 'pending' }
  /** No token, or one that opens nothing: the answer is the same whatever the reason. */
  | { status: 'broken' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; token: string; data: OpenedShopVerification }

/**
 * What the link of the address opens (docs/specs/0031-shop-verification-link.md): the token is read
 * from the address after the `#` and sent to the API in a body, once for the pages of a tab, kept
 * in memory alone. Each opening counts against a limit, so nothing asks again by itself.
 */
export function useVerification(): Verification {
  const { hash } = useLocation()
  const token = tokenFromHash(hash)
  const opened = useQuery({
    queryKey: ['shop-verification', token],
    queryFn: () => openVerification(token ?? ''),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
    // A page that comes back, from the shop to the edition, finds the answer where it was left.
    retryOnMount: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  })
  if (token === null || (opened.isError && isNotFound(opened.error))) return { status: 'broken' }
  if (opened.isError) return { status: 'error', error: opened.error }
  if (opened.isPending) return { status: 'pending' }
  return { status: 'ready', token, data: opened.data }
}
