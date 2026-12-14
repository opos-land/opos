import { useLingui } from '@lingui/react/macro'
import { type ListedEdition, type ListedTicketSales, SHOP_CURRENCY } from '@opos/contract'
import { formatMoney, isLocale } from '@opos/i18n'
import { cn } from 'cn'
import { editionPath } from '../../../shared/config/routes'
import { activeLocale } from '../../../shared/lib/i18n'
import { PrefetchLink, stretchedLinkClass } from '../../../shared/ui'
import { prefetchEdition } from '../api/prefetch'
import { useConventionTime } from '../hooks/use-convention-time'
import { underWay } from '../model/edition-groups'
import { conventionBeside } from '../model/listed-edition'
import { ConventionLogo } from './convention-logo'
import { BuildingIcon, DateIcon, LocationIcon, TicketIcon } from '../../../shared/ui'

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
        'text-caption inline-flex items-center gap-1 tabular-nums',
        sales.state === 'on-sale' && 'font-bold',
      )}
    >
      <TicketIcon aria-hidden className="size-3.5 shrink-0" />
      {text}
    </span>
  )
}

/** An entry of the directory: a card of one width, which a phone's column holds whole. */
export const entryClass = 'relative flex w-82 max-w-full flex-col'
/** The card's frame under its tab, which the directory's skeleton draws as well. */
export const cardFrameClass = 'index-card flex min-h-49 flex-1 flex-col overflow-hidden'
/** The strip of a card's logo, and of the skeleton's: a fixed height. */
export const cardStripRatioClass = 'h-27'
/** The padding of a card's body, which the directory's skeleton draws as well. */
export const cardBodyClass = 'px-4 py-3'

/**
 * An edition in the list of every convention's editions, an index card that leads to its page
 * as a whole: its dates in the convention's time zone on the tab, the convention's logo on a
 * strip where it has one, the edition's name, the convention's where the name does not hold it,
 * and the city. A coming edition says where its ticket sales stand; one under way is drawn as
 * chosen.
 */
export function EditionCard({
  edition,
  now,
  past,
}: {
  edition: ListedEdition
  now: Date
  past: boolean
}) {
  const { tenant, startsAt, endsAt } = edition
  const time = useConventionTime(tenant.timezone)
  const convention = conventionBeside(edition.name, tenant.name)
  const path = editionPath(tenant.slug, edition.slug)
  const running = !past && underWay(edition, now)

  return (
    <li className={entryClass}>
      <span
        className={cn(
          'index-tab',
          running && 'border-highlight bg-highlight text-highlight-foreground',
        )}
      >
        <DateIcon aria-hidden className="size-3.5 shrink-0" />
        {time.shortDates(startsAt, endsAt)}
      </span>
      <div className={cn(cardFrameClass, running && 'border-transparent bg-tint')}>
        {tenant.logo && (
          <span
            className={cn(
              // The logo is laid over the strip, which so keeps its shape whatever the logo's size.
              'relative overflow-hidden',
              cardStripRatioClass,
              running ? 'bg-card' : 'bg-secondary',
            )}
          >
            <ConventionLogo
              tenantSlug={tenant.slug}
              logo={tenant.logo}
              variant="large"
              className="absolute inset-0 m-auto h-auto max-h-16/25 w-auto max-w-7/10 object-contain"
            />
          </span>
        )}
        <div className={cn('flex min-w-0 flex-col items-start gap-1', cardBodyClass)}>
          <PrefetchLink
            to={path}
            prefetch={(client) => prefetchEdition(client, tenant.slug, edition.slug)}
            className={cn('text-heading text-balance after:rounded-lg', stretchedLinkClass)}
          >
            {edition.name}
          </PrefetchLink>
          {convention && (
            <span className="text-caption inline-flex items-center gap-1">
              <BuildingIcon aria-hidden className="size-3.5 shrink-0" />
              {convention}
            </span>
          )}
          {edition.venueCity && (
            <span className="text-caption inline-flex items-center gap-1">
              <LocationIcon aria-hidden className="size-3.5 shrink-0" />
              {edition.venueCity}
            </span>
          )}
          {!past && edition.ticketSales && <TicketSales sales={edition.ticketSales} />}
        </div>
      </div>
    </li>
  )
}
