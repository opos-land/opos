import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { type ListedEdition, type ListedTicketSales, SHOP_CURRENCY } from '@opos/contract'
import { formatMoney, isLocale } from '@opos/i18n'
import { cn } from 'cn'
import { Building2, CalendarDays, Heart, MapPin, Ticket } from 'lucide-react'
import { activeLocale } from '../../../shared/lib/i18n'
import { buttonVariants, PrefetchLink } from '../../../shared/ui'
import { prefetchEdition, prefetchProgram } from '../api/prefetch'
import { useConventionTime } from '../hooks/use-convention-time'
import { underWay } from '../model/edition-groups'
import { conventionBeside } from '../model/listed-edition'
import { ConventionLogo } from './convention-logo'

/**
 * Where the ticket sales of a coming edition stand: from what price a ticket sells now, or that
 * tickets are free where every one on sale costs nothing; else that sales have not started, that
 * tickets are sold out or that sales are over.
 */
function TicketSales({ sales }: { sales: ListedTicketSales }) {
  const { t, i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  let text: string
  if (sales.state === 'on-sale') {
    const price = formatMoney(sales.fromMinor, SHOP_CURRENCY, locale)
    text = sales.toMinor === 0 ? t`Free` : t`From ${price}`
  } else if (sales.state === 'not-yet') text = t`Ticket sales have not started yet`
  else if (sales.state === 'sold-out') text = t`Tickets sold out`
  else text = t`Ticket sales are over`
  return (
    <span
      className={cn(
        'inline-flex items-center gap-[0.3125rem] pt-0.5 text-sm tabular-nums',
        sales.state === 'on-sale' ? 'font-bold' : 'text-muted-foreground',
      )}
    >
      <Ticket aria-hidden className="size-3.5 shrink-0" />
      {text}
    </span>
  )
}

/**
 * An edition in the list of every convention's editions, an index card that leads to its page
 * as a whole: its dates in the convention's time zone on the tab, the convention's logo on a
 * strip where it has one, the edition's name, the convention's where the name does not hold it,
 * and the city. A coming edition says where its ticket sales stand; one under way is drawn as
 * chosen and leads straight to its programme. A signed-in account sees how many items of the
 * edition it liked.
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
  const { tenant, startsAt, endsAt } = edition
  const time = useConventionTime(tenant.timezone)
  const convention = conventionBeside(edition.name, tenant.name)
  const path = `/conventions/${tenant.slug}/${edition.slug}`
  const running = !past && underWay(edition, now)

  return (
    <li className="relative flex h-full flex-col">
      <span
        className={cn(
          'index-tab gap-[0.3125rem] lg:text-sm',
          running && 'bg-highlight text-highlight-foreground dark:border-highlight',
        )}
      >
        <CalendarDays aria-hidden className="size-[0.8125rem] shrink-0" />
        {time.shortDates(startsAt, endsAt)}
      </span>
      <div
        className={cn(
          'index-card flex flex-1 flex-col overflow-hidden',
          running && 'bg-tint dark:border-transparent',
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
        <div className="flex min-w-0 flex-col items-start gap-[0.3125rem] px-3.5 pt-3 pb-[0.8125rem] lg:gap-1 lg:px-4.5 lg:pt-4 lg:pb-4.5">
          <PrefetchLink
            to={path}
            prefetch={(client) => prefetchEdition(client, tenant.slug, edition.slug)}
            className="leading-snug font-bold text-balance after:absolute after:inset-0 after:rounded-[0.875rem] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 lg:text-lg"
          >
            {edition.name}
          </PrefetchLink>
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
          {!past && edition.ticketSales && <TicketSales sales={edition.ticketSales} />}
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
        {running && (
          <PrefetchLink
            to={`${path}/program`}
            prefetch={(client) => prefetchProgram(client, tenant.slug, edition.slug)}
            className={cn(
              buttonVariants(),
              'relative mx-3.5 mb-3.5 self-start lg:mx-4.5 lg:mb-4.5',
            )}
          >
            <Trans>See the programme</Trans>
          </PrefetchLink>
        )}
      </div>
    </li>
  )
}
