import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { cn } from 'cn'
import { useId } from 'react'
import { Link } from 'react-router'
import { checkoutPath } from '../../../shared/config/routes'
import { linkClass, secondaryActionClass } from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import { checkoutStart, useShownOffer } from '../hooks/use-shown-offer'
import { BlockedBandNotices } from './band-notice'
import { TicketState } from './ticket-state'

/**
 * The tickets of an edition, as its own page offers them: each ticket type its shop sells on an
 * index card with its price on the tab, what it is and includes, and the way to its checkout, or
 * why it cannot be chosen now; or the organizers' message while nothing is on sale. A shop its
 * organizers have not opened shows nothing, nor one whose offer cannot be read, but to its orgs
 * who see it before it opens (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1).
 */
export function EditionTickets({
  tenantSlug,
  editionSlug,
  id,
}: {
  tenantSlug: string
  editionSlug: string
  /** The section's own address on the page. */
  id?: string
}) {
  const shown = useShownOffer(tenantSlug, editionSlug)
  if (shown.status !== 'ready' || !(shown.offer.open || shown.preview)) return null
  return (
    <EditionTicketsView
      offer={shown.offer}
      checkout={(ticketType) =>
        checkoutPath(tenantSlug, editionSlug, checkoutStart(ticketType, shown))
      }
      id={id}
    />
  )
}

/**
 * The tickets of an edition's page for an offer already known, each with the address of its
 * checkout: the part of the page the holder of a verification link reads as buyers do
 * (docs/specs/0030-shop-verification-link.md, V1).
 */
export function EditionTicketsView({
  offer: data,
  checkout,
  id,
}: {
  offer: Offer
  /** The address of the checkout of a ticket type, `none` for merchandise alone. */
  checkout: (ticketType: string) => string
  id?: string
}) {
  const { t } = useLingui()
  const money = useMoney(data.currency)
  const headingId = useId()
  return (
    <section id={id} aria-labelledby={headingId} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id={headingId} className="text-title">
          <Trans>Tickets</Trans>
        </h2>
        <p className="text-muted-foreground max-w-2xl">
          <Trans>
            A ticket is your admission. Once it is paid, an email brings the QR code you show at the
            entrance.
          </Trans>
        </p>
      </div>
      <BlockedBandNotices offer={data} />
      {data.onSale ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-x-6 gap-y-5">
          {data.ticketTypes.map((type) => {
            const onSale = type.state === 'on-sale'
            const perks = type.perks.join(', ')
            return (
              <li key={type.id} className="flex flex-col">
                {type.priceMinor !== null && (
                  <p
                    className={cn('index-tab text-subheading', !onSale && 'text-muted-foreground')}
                  >
                    {money(type.priceMinor)}
                  </p>
                )}
                <div
                  className={cn(
                    'index-card flex flex-1 flex-col gap-2 px-4.5 pt-4 pb-4.5',
                    type.priceMinor === null && 'rounded-tl-lg',
                  )}
                >
                  <h3 className="text-heading">{type.name}</h3>
                  {type.shortDescription && <p>{type.shortDescription}</p>}
                  {type.perks.length > 0 && (
                    <p className="text-muted-foreground text-body">
                      <Trans>Includes: {perks}</Trans>
                    </p>
                  )}
                  <div className="mt-auto pt-2">
                    {onSale ? (
                      <Link
                        to={checkout(type.id)}
                        className={secondaryActionClass}
                        aria-label={t`Choose ${type.name}`}
                      >
                        <Trans>Choose</Trans>
                      </Link>
                    ) : (
                      <p className="text-muted-foreground flex min-h-11 items-center font-bold">
                        <TicketState state={type.state} />
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="index-card rounded-tl-lg px-4.5 py-4">
          {data.salesClosedMessage ?? <Trans>Sales are closed for now.</Trans>}
        </p>
      )}
      {data.onSale && (
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-body">
          <span className="text-muted-foreground">
            <Trans>Every price is a gross amount.</Trans>
          </span>
          {data.merchOnly && data.items.length > 0 && (
            <Link
              to={checkout('none')}
              className={cn(linkClass, 'inline-flex min-h-11 items-center')}
            >
              <Trans>Order merchandise</Trans>
            </Link>
          )}
        </p>
      )}
    </section>
  )
}
