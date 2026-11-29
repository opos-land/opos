import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from '../../../shared/lib/session'
import { scheduleOptions } from '../../schedule'
import { likeOptions, publicKey, unlikeOptions } from '../api/conventions'

/**
 * The likes of the account that is signed in and the two ways to change them (PRODUCT.md 7). The
 * account's likes are its schedule, asked for only once someone is signed in; a like changes the
 * counts of every convention page.
 */
export function useLikes(tenantSlug: string) {
  const queryClient = useQueryClient()
  const status = useSession((state) => state.status)
  const signedIn = useSession((state) => Boolean(state.account))
  const schedule = useQuery({ ...scheduleOptions(), enabled: signedIn })
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: publicKey() }),
      queryClient.invalidateQueries({ queryKey: scheduleOptions().queryKey }),
    ])
  // The control shows a like at once; only a failure is a notification (query-client.ts).
  const like = useMutation({
    ...likeOptions(tenantSlug),
    meta: { success: false },
    onSuccess: refresh,
  })
  const unlike = useMutation({
    ...unlikeOptions(tenantSlug),
    meta: { success: false },
    onSuccess: refresh,
  })

  return { status, signedIn, schedule, like, unlike }
}

export type Likes = ReturnType<typeof useLikes>
