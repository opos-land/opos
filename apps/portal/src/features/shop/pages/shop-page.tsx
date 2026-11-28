import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Link, useParams } from 'react-router'
import { env } from '../../../shared/config/env'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Alert,
  AlertDescription,
  buttonVariants,
  ErrorMessage,
  linkClass,
  LoadingView,
  NotFoundView,
  Page,
  plateLinkClass,
} from '../../../shared/ui'
import { offerOptions } from '../api/shop'
import { useMoney, useSentence } from '../hooks/use-money'
import { documentVersionUrl } from '../model/files'

type TicketType = Offer['ticketTypes'][number]

/** How a payment method a provider's module lists is named; one the shop does not know, as it is. */
function useMethodName() {
  const { t } = useLingui()
  return (method: string) =>
    ({ blik: 'BLIK', transfer: t`bank transfer`, card: t`payment card` })[method] ?? method
}

/** The brand of a payment provider; none for the fake one, which has a sentence of its own. */
const PROVIDER_BRANDS: Partial<Record<NonNullable<Offer['provider']>['name'], string>> = {
  przelewy24: 'Przelewy24',
}

/** Why a ticket type cannot be chosen now, or nothing while it is on sale. */
function StateOf({ state }: { state: TicketType['state'] }) {
  if (state === 'not-yet') return <Trans>Not yet on sale</Trans>
  if (state === 'closed') return <Trans>Sales closed</Trans>
  if (state === 'sold-out') return <Trans>Sold out</Trans>
  return null
}

/**
 * The shop of a published edition (docs/specs/0004-checkout-and-orders.md, S1-S6): what it sells
 * now, each price gross and with its currency, or the org's "sales closed" message instead of
 * products. It never shows how much is left.
 */
export function ShopPage() {
  const { t } = useLingui()
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const offer = useQuery(offerOptions(tenantSlug, editionSlug))
  usePageTitle(t`Shop`)
  const money = useMoney(offer.data?.currency ?? 'PLN')
  const methodName = useMethodName()
  const sentence = useSentence()
  const base = `/conventions/${tenantSlug}/${editionSlug}`

  if (offer.isError) {
    return isNotFound(offer.error) ? <NotFoundView /> : <ErrorMessage error={offer.error} />
  }
  if (offer.isPending) return <LoadingView />
  const { data } = offer
  const selling = data.open && data.onSale
  const methods = data.provider?.methods.map(methodName).join(', ') ?? ''
  const provider = data.provider ? PROVIDER_BRANDS[data.provider.name] : undefined
  const checkout = (ticketType: string) => `${base}/shop/checkout?ticketType=${ticketType}`

  const rowLink = cn(linkClass, 'inline-flex min-h-11 items-center')

  return (
    <Page
      width="wide"
      title={<Trans>Shop</Trans>}
      back={
        <Link to={base} className={plateLinkClass}>
          <Trans>Back to the edition</Trans>
        </Link>
      }
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-14 lg:gap-y-8">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-[999_1_35rem]">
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
                  <li
                    key={type.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-[0.875rem] border p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:rounded-2xl lg:px-5 lg:py-4.5',
                      onSale && 'bg-card',
                    )}
                  >
                    <div className="flex min-w-0 flex-col gap-[0.1875rem] lg:flex-[999_1_17.5rem]">
                      <h2 className="text-[1.0625rem] leading-snug font-bold">{type.name}</h2>
                      {type.shortDescription && (
                        <p className="text-muted-foreground text-[0.90625rem]">
                          {type.shortDescription}
                        </p>
                      )}
                    </div>
                    <div
                      className={cn(
                        'flex items-center justify-between gap-3 lg:ml-auto lg:gap-4.5',
                        onSale && 'min-h-11',
                      )}
                    >
                      {type.priceMinor !== null && (
                        <p
                          className={cn(
                            'tabular-nums',
                            onSale
                              ? 'text-xl font-extrabold tracking-[-0.01em]'
                              : 'text-muted-foreground font-bold',
                          )}
                        >
                          {money(type.priceMinor)}
                        </p>
                      )}
                      {onSale ? (
                        <Link
                          to={checkout(type.id)}
                          className={buttonVariants()}
                          aria-label={t`Choose ${type.name}`}
                        >
                          <Trans>Choose</Trans>
                        </Link>
                      ) : (
                        <p className="text-muted-foreground font-semibold">
                          <StateOf state={type.state} />
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
              {data.merchOnly && data.items.length > 0 && (
                <li className="bg-card flex flex-col gap-3 rounded-[0.875rem] border p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:rounded-2xl lg:px-5 lg:py-4.5">
                  <div className="flex min-w-0 flex-col gap-[0.1875rem] lg:flex-[999_1_17.5rem]">
                    <h2 className="text-[1.0625rem] leading-snug font-bold">
                      <Trans>Merch only</Trans>
                    </h2>
                    <p className="text-muted-foreground text-[0.90625rem]">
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
            <p className="text-muted-foreground text-sm">
              <Trans>Every price is a gross amount.</Trans>
            </p>
          )}
        </div>
        <section
          aria-label={t`Payment, documents and the seller`}
          className="flex min-w-0 flex-col gap-4 border-t pt-4.5 text-[0.90625rem] lg:flex-[1_1_17.5rem] lg:border-t-0 lg:pt-0"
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
          {(data.documents.length > 0 || data.faqUrl) && (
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
                {data.faqUrl && (
                  <li>
                    <a href={data.faqUrl} className={rowLink} target="_blank" rel="noreferrer">
                      <Trans>Frequently asked questions</Trans>
                    </a>
                  </li>
                )}
              </ul>
            </div>
          )}
          {data.seller && (
            <address className="flex flex-col gap-0.5 not-italic">
              <h2 className="mb-0.5 font-bold">
                <Trans>Seller</Trans>
              </h2>
              <span>{data.seller.name}</span>
              <span>{data.seller.address}</span>
              <span>{data.seller.registrationNumber}</span>
              <a
                href={`mailto:${data.seller.contactEmail}`}
                className={cn(rowLink, 'self-start [overflow-wrap:anywhere]')}
              >
                {data.seller.contactEmail}
              </a>
            </address>
          )}
        </section>
      </div>
    </Page>
  )
}
