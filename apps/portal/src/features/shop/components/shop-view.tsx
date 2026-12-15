import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link } from 'react-router'
import { env } from '../../../shared/config/env'
import {
  Alert,
  AlertDescription,
  buttonVariants,
  secondaryActionClass,
  linkClass,
  Page,
} from '../../../shared/ui'
import { useMoney, useSentence } from '../hooks/use-money'
import { documentVersionUrl } from '../model/files'
import { BlockedBandNotices } from './band-notice'
import { TicketState } from './ticket-state'

/** How a payment method a provider's module lists is named; one the shop does not know, as it is. */
function useMethodName() {
  const { t } = useLingui()
  return (method: string) =>
    ({ blik: 'BLIK', transfer: t`bank transfer`, card: t`payment card` })[method] ?? method
}

/** The brand of a payment provider; none for the fake one, which has a sentence of its own. */
const PROVIDER_BRANDS: Partial<Record<NonNullable<Offer['provider']>['name'], string>> = {
  przelewy24: 'Przelewy24',
  stripe: 'Stripe',
}

/**
 * The shop's page for an offer already known (docs/specs/0004-checkout-and-orders.md, S1-S6): what
 * it sells now, each price gross and with its currency, or the org's "sales closed" message
 * instead of products, with the payment and the documents. The page that reads the offer says
 * what stands around it: the notice, the moment a preview is shown at, the seller, the way back
 * and the address of each checkout. It never shows how much is left.
 */
export function ShopView({
  tenantSlug,
  offer: data,
  preview,
  notice,
  moment,
  below,
  back,
  checkout,
  questions,
}: {
  tenantSlug: string
  offer: Offer
  /** Whether only the edition's orgs, or the holder of a verification link, see the shop. */
  preview: boolean
  notice: ReactNode
  /** The choice of the moment a preview is shown at, naming it where the checkout's notice does. */
  moment?: ReactNode
  /** The last part of the page: the seller band. */
  below: ReactNode
  back: ReactNode
  /** The address of the checkout of a ticket type, `none` for merchandise alone. */
  checkout: (ticketType: string) => string
  /** The way to the edition's questions, while it shows some. */
  questions: { to: string; state?: unknown } | null
}) {
  const { t } = useLingui()
  const money = useMoney(data.currency)
  const methodName = useMethodName()
  const sentence = useSentence()
  // Its orgs walk a shop that is not open yet as its buyers will (S1-S3); nothing is ordered.
  const selling = (data.open || preview) && data.onSale
  const methods = data.provider?.methods.map(methodName).join(', ') ?? ''
  const provider = data.provider ? PROVIDER_BRANDS[data.provider.name] : undefined

  const rowLink = cn(linkClass, 'inline-flex min-h-11 items-center')

  return (
    <Page width="wide" title={<Trans>Shop</Trans>} below={below} back={back}>
      <div className="flex flex-col gap-5 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-14 lg:gap-y-8">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-[999_1_35rem]">
          {notice}
          {moment}
          {/* docs/specs/0026-age-band-messages-and-blocks.md, A6: before the ticket types. */}
          <BlockedBandNotices offer={data} />
          {!selling && (
            <Alert>
              <AlertDescription>
                {data.salesClosedMessage ?? <Trans>Sales are closed for now.</Trans>}
              </AlertDescription>
            </Alert>
          )}
          {selling && (
            <ul className="flex flex-col gap-2.5">
              {data.ticketTypes.map((type) => {
                const onSale = type.state === 'on-sale'
                return (
                  <li key={type.id} className="flex flex-col">
                    {type.priceMinor !== null && (
                      <p
                        className={cn(
                          'index-tab text-subheading',
                          !onSale && 'text-muted-foreground',
                        )}
                      >
                        {money(type.priceMinor)}
                      </p>
                    )}
                    <div
                      className={cn(
                        'index-card flex flex-col gap-3 p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:px-5 lg:py-4.5',
                        type.priceMinor === null && 'rounded-tl-lg',
                      )}
                    >
                      <div className="flex min-w-0 flex-col gap-0.75 lg:flex-[999_1_17.5rem]">
                        <h2 className="text-heading">{type.name}</h2>
                        {type.shortDescription && (
                          <p className="text-muted-foreground text-body">{type.shortDescription}</p>
                        )}
                      </div>
                      {onSale ? (
                        <Link
                          to={checkout(type.id)}
                          className={cn(secondaryActionClass, 'self-end lg:ml-auto lg:self-auto')}
                          aria-label={t`Choose ${type.name}`}
                        >
                          <Trans>Choose</Trans>
                        </Link>
                      ) : (
                        <p className="text-muted-foreground font-semibold lg:ml-auto">
                          <TicketState state={type.state} />
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
              {data.merchOnly && data.items.length > 0 && (
                <li className="index-card flex flex-col gap-3 rounded-tl-lg p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:px-5 lg:py-4.5">
                  <div className="flex min-w-0 flex-col gap-0.75 lg:flex-[999_1_17.5rem]">
                    <h2 className="text-heading">
                      <Trans>Merch only</Trans>
                    </h2>
                    <p className="text-muted-foreground text-body">
                      <Trans>
                        Order merchandise without a ticket and pick it up at the convention.
                      </Trans>
                    </p>
                  </div>
                  <Link
                    to={checkout('none')}
                    className={cn(buttonVariants({ variant: 'outline' }), 'self-end lg:ml-auto')}
                  >
                    <Trans>Order merchandise</Trans>
                  </Link>
                </li>
              )}
            </ul>
          )}
          {selling && (
            <p className="text-muted-foreground text-body">
              <Trans>Every price is a gross amount.</Trans>
            </p>
          )}
        </div>
        <section
          aria-label={t`Payment and documents`}
          className="flex min-w-0 flex-col gap-4 border-t pt-4.5 text-body lg:flex-[1_1_17.5rem] lg:border-t-0 lg:pt-0"
        >
          {data.provider && (
            <div className="flex flex-col gap-0.5">
              <h2 className="mb-0.5 font-bold">
                <Trans>Payment</Trans>
              </h2>
              <p>
                {provider ? (
                  <Trans>Payments are handled by {provider}.</Trans>
                ) : (
                  <Trans>Payments are handled by a fake provider that takes no money.</Trans>
                )}
              </p>
              {data.provider.methods.length > 0 && (
                <p>
                  <Trans>Payment methods: {methods}</Trans>
                </p>
              )}
              {data.provider.consent && data.provider.consent.links.length > 0 && (
                <ul className="flex flex-col">
                  {data.provider.consent.links.map((link) => (
                    <li key={link.url}>
                      <a href={link.url} className={rowLink} target="_blank" rel="noreferrer">
                        {sentence(link.label)}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {(data.documents.length > 0 || questions) && (
            <div className="flex flex-col gap-0.5">
              <h2 className="mb-0.5 font-bold">
                <Trans>Documents</Trans>
              </h2>
              <ul className="flex flex-col">
                {data.documents.map((document) => (
                  <li key={document.versionId}>
                    <a
                      href={documentVersionUrl(env.VITE_API_URL, tenantSlug, document.versionId)}
                      className={rowLink}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {document.title}
                    </a>
                  </li>
                ))}
                {questions && (
                  <li>
                    <Link to={questions.to} state={questions.state} className={rowLink}>
                      <Trans>Frequently asked questions</Trans>
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          )}
        </section>
      </div>
    </Page>
  )
}
