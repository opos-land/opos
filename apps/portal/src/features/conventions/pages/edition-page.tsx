import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Link, useParams } from 'react-router'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  buttonVariants,
  ErrorMessage,
  linkClass,
  LoadingView,
  NotFoundView,
  Page,
} from '../../../shared/ui'
import { conventionOptions, editionOptions } from '../api/conventions'
import { ConventionLogo } from '../components/convention-logo'
import { useConventionTime } from '../hooks/use-convention-time'

/** A button on the plate: a focus ring the plate does not swallow. */
const onPlate = 'focus-visible:border-plate-foreground focus-visible:ring-plate-foreground/50'

/**
 * One published edition, past or coming. Its plate names it, says in short when and where it
 * takes place, in the convention's time zone, and leads on to its programme and its shop; below
 * stand the dates and the venue in full, then its convention with the logo. An edition with no
 * venue set says nothing of a place.
 */
export function EditionPage() {
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const convention = useQuery(conventionOptions(tenantSlug))
  const edition = useQuery(editionOptions(tenantSlug, editionSlug))
  usePageTitle(edition.data?.name ?? convention.data?.name)
  const time = useConventionTime(convention.data?.timezone ?? 'UTC')
  const base = `/conventions/${tenantSlug}`

  if (convention.isError || edition.isError) {
    const failed = convention.error ?? edition.error
    return isNotFound(failed) ? <NotFoundView /> : <ErrorMessage error={failed} />
  }
  if (convention.isPending || edition.isPending) return <LoadingView />

  const { name, startsAt, endsAt, venueName, venueAddress, venueCity } = edition.data
  const venue = [venueName, venueAddress, venueCity].filter((part) => part !== null)
  const place = [venueName, venueCity].filter((part) => part !== null).join(', ')
  const editionPath = `${base}/${editionSlug}`
  return (
    <Page
      title={name}
      lead={
        <>
          <span>{time.dates(startsAt, endsAt)}</span>
          {place && (
            <>
              {' · '}
              <span>{place}</span>
            </>
          )}
        </>
      }
      actions={
        <>
          <Link
            to={`${editionPath}/program`}
            className={cn(
              buttonVariants(),
              onPlate,
              'bg-highlight text-highlight-foreground hover:bg-highlight/85',
            )}
          >
            <Trans>See the programme</Trans>
          </Link>
          <Link
            to={`${editionPath}/shop`}
            className={cn(
              buttonVariants({ variant: 'outline' }),
              onPlate,
              'border-plate-foreground/55 text-plate-foreground hover:bg-plate-foreground/10 hover:text-plate-foreground dark:border-plate-foreground/55 dark:hover:bg-plate-foreground/10 bg-transparent dark:bg-transparent',
            )}
          >
            <Trans>Go to the shop</Trans>
          </Link>
        </>
      }
    >
      <dl className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground text-sm">
            <Trans>When</Trans>
          </dt>
          <dd className="font-medium first-letter:uppercase">{time.days(startsAt, endsAt)}</dd>
        </div>
        {venue.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-sm">
              <Trans>Where</Trans>
            </dt>
            <dd>
              <address className="flex flex-col font-medium not-italic">
                {venue.map((part) => (
                  <span key={part}>{part}</span>
                ))}
              </address>
            </dd>
          </div>
        )}
      </dl>
      <p className="flex items-center gap-3 border-t pt-5">
        <ConventionLogo tenantSlug={tenantSlug} logo={convention.data.logo} variant="large" />
        <Link to={base} className={linkClass}>
          {convention.data.name}
        </Link>
      </p>
    </Page>
  )
}
