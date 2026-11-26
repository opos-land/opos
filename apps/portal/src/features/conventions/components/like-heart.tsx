import { useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { HeartIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { Button, buttonVariants } from '../../../shared/ui'
import { loginPath, mfaPath } from '../../auth'
import { type Likes } from '../hooks/use-likes'

/** A phone's target around the heart. */
const control = 'size-11 text-muted-foreground'

/**
 * The like of one programme item in a row of a list, as a heart: empty until liked, filled after.
 * Liking is possible until the edition ends, while a like can be taken away at any time
 * (PRODUCT.md 7); a visitor is led to sign in, and back to the list.
 */
export function LikeHeart({
  likes,
  editionId,
  programItemId,
  ended,
}: {
  likes: Likes
  editionId: string
  programItemId: string
  ended: boolean
}) {
  const { t } = useLingui()
  const location = useLocation()
  const { status, signedIn, schedule, like, unlike } = likes

  if (status === 'loading') return null
  if (!signedIn) {
    if (ended) return null
    const here = `${location.pathname}${location.search}`
    const waitsForCode = status === 'mfa-required'
    return (
      <Link
        to={waitsForCode ? mfaPath(here) : loginPath(here)}
        aria-label={
          waitsForCode ? t`Finish signing in to like this item` : t`Sign in to like this item`
        }
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon-lg' }), control)}
      >
        <HeartIcon aria-hidden="true" className="size-5" />
      </Link>
    )
  }
  if (!schedule.data) return null

  const params = { editionId, programItemId }
  if (schedule.data.some((item) => item.id === programItemId)) {
    return (
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={t`Remove the like`}
        disabled={unlike.isPending}
        className={cn(control, 'text-primary hover:text-primary')}
        onClick={() => unlike.mutate({ params })}
      >
        <HeartIcon aria-hidden="true" className="size-5 fill-current" />
      </Button>
    )
  }
  if (ended) return null
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      aria-label={t`Like`}
      disabled={like.isPending}
      className={control}
      onClick={() => like.mutate({ params })}
    >
      <HeartIcon aria-hidden="true" className="size-5" />
    </Button>
  )
}
