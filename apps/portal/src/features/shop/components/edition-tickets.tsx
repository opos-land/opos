import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { useId } from 'react'
import { Link } from 'react-router'
import { checkoutPath } from '../../../shared/config/routes'
import { Alert, AlertDescription, AlertTitle, buttonVariants, linkClass } from '../../../shared/ui'
import { bandTitle, blockedBands } from '../model/age-bands'
import { useMoney } from '../hooks/use-money'
import { checkoutStart, useShownOffer } from '../hooks/use-shown-offer'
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
  const { t, i18n } = useLingui()
  const shown = useShownOffer(tenantSlug, editionSlug)
  const offer = shown.status === 'ready' ? shown.offer : undefined
  const money = useMoney(offer?.currency ?? 'PLN')
  const headingId = useId()
  if (shown.status !== 'ready' || !(shown.offer.open || shown.preview)) return null
  const data = shown.offer
  const checkout = (ticketType: string) =>
    checkoutPath(tenantSlug, editionSlug, checkoutStart(ticketType, shown))

  return (
    <section id={id} aria-labelledby={headingId} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2
          id={headingId}
          className="text-[1.625rem] leading-tight font-extrabold tracking-tight lg:text-3xl"
        >
          <Trans>Tickets</Trans>
        </h2>
        <p className="text-muted-foreground max-w-2xl">
          <Trans>
            A ticket is your admission. Once it is paid, an email brings the QR code you show at the
            entrance.
          </Trans>
        </p>
      </div>
      {blockedBands(data).map((band) => {
        return (
          // A6: the band the edition sells no ticket to, said before the ticket types.
          <Alert key={band} role="status">
            <AlertTitle>{bandTitle(band, data.ageBands, i18n)}</AlertTitle>
            <AlertDescription className="whitespace-pre-line">
              {data.ageBandSettings[band].message}
            </AlertDescription>
          </Alert>
        )
      })}
      {data.onSale ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-x-6 gap-y-5">
          {data.ticketTypes.map((type) => {
            const onSale = type.state === 'on-sale'
            const perks = type.perks.join(', ')
            return (
              <li key={type.id} className="flex flex-col">
                {type.priceMinor !== null && (
                  <p
                    className={cn('index-tab text-[0.9375rem]', !onSale && 'text-muted-foreground')}
                  >
                    {money(type.priceMinor)}
                  </p>
                )}
                <div
                  className={cn(
                    'index-card flex flex-1 flex-col gap-2 px-4.5 pt-4 pb-4.5',
                    type.priceMinor === null && 'rounded-tl-[0.875rem]',
                  )}
                >
                  <h3 className="text-[1.0625rem] leading-snug font-extrabold">{type.name}</h3>
                  {type.shortDescription && <p>{type.shortDescription}</p>}
                  {type.perks.length > 0 && (
                    <p className="text-muted-foreground text-sm">
                      <Trans>Includes: {perks}</Trans>
                    </p>
                  )}
                  <div className="mt-auto pt-2">
                    {onSale ? (
                      <Link
                        to={checkout(type.id)}
                        className={buttonVariants()}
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
        <p className="index-card rounded-tl-[0.875rem] px-4.5 py-4">
          {data.salesClosedMessage ?? <Trans>Sales are closed for now.</Trans>}
        </p>
      )}
      {data.onSale && (
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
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
