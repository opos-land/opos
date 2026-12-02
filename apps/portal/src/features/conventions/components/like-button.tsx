import { Trans } from '@lingui/react/macro'
import { Link, useLocation } from 'react-router'
import { Button, ErrorMessage, linkClass } from '../../../shared/ui'
import { loginPath, mfaPath } from '../../auth'
import { useLikes } from '../hooks/use-likes'

/**
 * Liking a programme item (PRODUCT.md 7): possible until the edition ends, while a like can be
 * taken away at any time. The account's likes are its schedule.
 */
export function LikeButton({
  tenantSlug,
  editionId,
  programItemId,
  ended,
}: {
  tenantSlug: string
  editionId: string
  programItemId: string
  ended: boolean
}) {
  const location = useLocation()
  const { status, signedIn, schedule, like, unlike } = useLikes(tenantSlug)
  const params = { editionId, programItemId }

  if (status === 'loading') return null
  if (!signedIn) {
    if (ended) return null
    const here = `${location.pathname}${location.search}`
    if (status === 'mfa-required') {
      return (
        <p>
          <Link to={mfaPath(here)} className={linkClass}>
            <Trans>Finish signing in to like this item</Trans>
          </Link>
        </p>
      )
    }
    return (
      <p>
        <Link to={loginPath(`${location.pathname}${location.search}`)} className={linkClass}>
          <Trans>Sign in to like this item</Trans>
        </Link>
      </p>
    )
  }
  if (schedule.isPending) return null
  if (schedule.isError) return <ErrorMessage error={schedule.error} />

  const liked = schedule.data.some((item) => item.id === programItemId)
  if (ended && !liked) return null
  return (
    <div className="flex flex-col gap-2">
      <div>
        {liked ? (
          <Button
            disabled={unlike.isPending}
            variant="outline"

            onClick={() => unlike.mutate({ params })}
          >
            <Trans>Remove the like</Trans>
          </Button>
        ) : (
          <Button disabled={like.isPending} onClick={() => like.mutate({ params })}>
            <Trans>Like</Trans>
          </Button>
        )}
      </div>
    </div>
  )
}
