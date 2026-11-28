import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { type ListedEdition } from '@opos/contract'
import { cn } from 'cn'
import { Building2, CalendarDays, Heart, MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { buttonVariants } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'
import { daysUntil, underWay } from '../model/edition-groups'
import { conventionBeside } from '../model/listed-edition'
import { ConventionLogo } from './convention-logo'

/** How far ahead a card still says in how many days its edition starts. */
const SOON_DAYS = 30

/**
 * An edition in the list of every convention's editions, the whole card leading to its page: the
 * convention's logo on a strip where it has one, the edition's name, the convention's where the
 * name does not hold it, the city, and to the side the dates in the convention's time zone. A
 * coming edition names its weekdays, and how soon it starts when that is near; one under way is
 * drawn as chosen, says until when it lasts and leads straight to its programme. A signed-in
 * account sees how many items of the edition it liked.
 */
export function EditionCard({
  edition,
  now,
  past,
  planned,
}: {
  edition: ListedEdition
  now: Date
  past: boolean
  planned: number
}) {
  const { t } = useLingui()
  const { tenant, startsAt, endsAt } = edition
  const time = useConventionTime(tenant.timezone)
  const convention = conventionBeside(edition.name, tenant.name)
  const path = `/conventions/${tenant.slug}/${edition.slug}`
  const running = !past && underWay(edition, now)
  const days = daysUntil(startsAt, tenant.timezone, now)
  const lastDay = time.shortDate(endsAt)
  const note = past
    ? null
    : running
      ? t`under way until ${lastDay}`
      : days >= 0 && days <= SOON_DAYS
        ? `${time.weekdays(startsAt, endsAt)}, ${time.inDays(days)}`
        : time.weekdays(startsAt, endsAt)

  return (
    <li
      className={cn(
        'relative flex h-full flex-col overflow-hidden rounded-[0.875rem] border lg:rounded-2xl',
        running ? 'bg-tint border-transparent' : 'bg-card',
      )}
    >
      {tenant.logo && (
        <span
          className={cn(
            // The logo is laid over the strip, which so keeps its shape whatever the logo's size.
            'relative aspect-[3/1] overflow-hidden',
            running ? 'bg-card' : 'bg-secondary',
          )}
        >
          <ConventionLogo
            tenantSlug={tenant.slug}
            logo={tenant.logo}
            variant="large"
            className="absolute inset-0 m-auto h-auto max-h-[64%] w-auto max-w-[70%] object-contain"
          />
        </span>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 px-3.5 pt-3 pb-[0.8125rem] lg:gap-x-4 lg:px-4.5 lg:pt-4 lg:pb-4.5">
        <div className="flex min-w-0 flex-col items-start gap-[0.3125rem] lg:gap-1">
          <Link
            to={path}
            className="rounded-[0.875rem] leading-snug font-bold text-balance after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 lg:text-lg"
          >
            {edition.name}
          </Link>
          {convention && (
            <span className="inline-flex items-center gap-[0.3125rem] text-sm">
              <Building2 aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
              {convention}
            </span>
          )}
          {edition.venueCity && (
            <span className="text-muted-foreground inline-flex items-center gap-[0.3125rem] text-sm lg:text-[0.9375rem]">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              {edition.venueCity}
            </span>
          )}
          {planned > 0 && (
            <span className="text-mark inline-flex items-center gap-1.5 pt-0.5 text-[0.8125rem] font-bold">
              <Heart aria-hidden className="size-3.5 shrink-0 fill-current" />
              <Plural
                value={planned}
                one="# item in your schedule"
                other="# items in your schedule"
              />
            </span>
          )}
        </div>
        <div className="flex max-w-[9.375rem] flex-col items-end gap-1 text-right lg:max-w-[11.25rem]">
          <span
            className={cn(
              'inline-flex items-center gap-[0.3125rem] rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold whitespace-nowrap tabular-nums lg:px-[0.6875rem] lg:py-[0.1875rem] lg:text-sm',
              running ? 'bg-highlight text-highlight-foreground' : 'bg-secondary',
            )}
          >
            <CalendarDays aria-hidden className="size-[0.8125rem] shrink-0" />
            {time.shortDates(startsAt, endsAt)}
          </span>
          {note && (
            <span
              className={cn(
                'text-[0.8125rem]',
                running ? 'text-mark font-bold' : 'text-muted-foreground',
              )}
            >
              {note}
            </span>
          )}
        </div>
      </div>
      {running && (
        <Link
          to={`${path}/program`}
          className={cn(buttonVariants(), 'relative mx-3.5 mb-3.5 self-start lg:mx-4.5 lg:mb-4.5')}
        >
          <Trans>See the programme</Trans>
        </Link>
      )}
    </li>
  )
}
