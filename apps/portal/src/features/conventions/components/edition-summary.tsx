import { Trans } from '@lingui/react/macro'
import { type PublicEdition } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { shopPath } from '../../../shared/config/routes'
import { buttonVariants } from '../../../shared/ui'
import { useShownOffer } from '../../shop'
import { useConventionTime } from '../hooks/use-convention-time'

/**
 * What a visitor needs first of an edition: when it takes place, in the convention's time zone,
 * where, and, while it is open, the way on to its shop, which its orgs also see before it opens
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1). An edition with no venue
 * set says nothing of a place.
 */
export function EditionSummary({
  edition,
  tenantSlug,
  timeZone,
}: {
  edition: PublicEdition
  tenantSlug: string
  timeZone: string
}) {
  const time = useConventionTime(timeZone)
  const shop = useShownOffer(tenantSlug, edition.slug)
  const shopShown = shop.status === 'ready' && (shop.offer.open || shop.preview)
  const venue = [edition.venueName, edition.venueAddress, edition.venueCity].filter(
    (part) => part !== null,
  )

  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <dt className="text-muted-foreground text-body">
            <Trans>When</Trans>
          </dt>
          <dd>{time.dates(edition.startsAt, edition.endsAt)}</dd>
        </div>
        {venue.length > 0 && (
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground text-body">
              <Trans>Where</Trans>
            </dt>
            <dd>
              <address className="flex flex-col not-italic">
                {venue.map((part) => (
                  <span key={part}>{part}</span>
                ))}
              </address>
            </dd>
          </div>
        )}
      </dl>
      {shopShown && (
        <Link
          to={shopPath(tenantSlug, edition.slug)}
          className={cn(buttonVariants(), 'self-start')}
        >
          <Trans>Go to the shop</Trans>
        </Link>
      )}
    </div>
  )
}
