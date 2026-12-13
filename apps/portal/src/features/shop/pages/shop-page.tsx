import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Link, useParams, useSearchParams } from 'react-router'
import { env } from '../../../shared/config/env'
import { checkoutPath, editionPath } from '../../../shared/config/routes'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Alert,
  AlertDescription,
  buttonVariants,
  ErrorMessage,
  linkClass,
  FormSkeleton,
  PageSkeleton,
  NotFoundView,
  Page,
  plateLinkClass,
} from '../../../shared/ui'
import { PreviewNotice, usePreviewEdition, usePreviewParts } from '../../preview'
import { conventionOptions, questionsOptions } from '../api/shop'
import { BlockedBandNotices } from '../components/band-notice'
import { hasMomentToChoose, PreviewMoment } from '../components/preview-moment'
import { TicketState } from '../components/ticket-state'
import { useMoney, useSentence } from '../hooks/use-money'
import { checkoutStart, useShownOffer } from '../hooks/use-shown-offer'
import { documentVersionUrl } from '../model/files'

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

/**
 * The shop of a published edition (docs/specs/0004-checkout-and-orders.md, S1-S6): what it sells
 * now, each price gross and with its currency, or the org's "sales closed" message instead of
 * products. It never shows how much is left.
 */
export function ShopPage() {
  const { t } = useLingui()
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const shown = useShownOffer(tenantSlug, editionSlug, params.get('at'))
  const convention = useQuery(conventionOptions(tenantSlug))
  const questions = useQuery(questionsOptions(tenantSlug, editionSlug))
  // An org who sees the shop before its edition is published reads its questions as its orgs do.
  const seen = usePreviewEdition(tenantSlug, editionSlug)
  const unpublished =
    shown.status === 'ready' && shown.preview && seen.edition?.isPublished === false
  const preview = usePreviewParts(tenantSlug, seen.edition, unpublished)
  usePageTitle(t`Shop`)
  const money = useMoney(shown.status === 'ready' ? shown.offer.currency : 'PLN')
  const methodName = useMethodName()
  const sentence = useSentence()
  const base = editionPath(tenantSlug, editionSlug)

  if (shown.status === 'error') return <ErrorMessage error={shown.error} />
  if (shown.status === 'not-found') return <NotFoundView />
  if (shown.status === 'pending') {
    return (
      <PageSkeleton title={<Trans>Shop</Trans>} width="wide">
        <FormSkeleton fields={2} action={false} />
      </PageSkeleton>
    )
  }
  const data = shown.offer
  const asked = ((unpublished ? preview.questions : questions.data)?.length ?? 0) > 0
  // Its orgs walk a shop that is not open yet as its buyers will (S1-S3); nothing is ordered.
  const selling = (data.open || shown.preview) && data.onSale
  const methods = data.provider?.methods.map(methodName).join(', ') ?? ''
  const provider = data.provider ? PROVIDER_BRANDS[data.provider.name] : undefined
  const checkout = (ticketType: string) =>
    checkoutPath(tenantSlug, editionSlug, checkoutStart(ticketType, shown))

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
          <PreviewNotice
            unpublished={unpublished}
            shopClosed={shown.preview && !data.open}
            testing={shown.preview && data.testing}
          />
          {/* The choice of the moment names it here, where the checkout's notice does. */}
          {shown.preview && hasMomentToChoose(shown.offer) && convention.data && (
            <PreviewMoment
              at={params.get('at') ?? shown.offer.at}
              moments={shown.offer.moments}
              timeZone={convention.data.timezone}
              onChange={(chosen) =>
                setParams(
                  (current) => {
                    current.set('at', chosen)
                    return current
                  },
                  { replace: true },
                )
              }
            />
          )}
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
                          'index-tab text-[0.9375rem]',
                          !onSale && 'text-muted-foreground',
                        )}
                      >
                        {money(type.priceMinor)}
                      </p>
                    )}
                    <div
                      className={cn(
                        'index-card flex flex-col gap-3 p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:px-5 lg:py-4.5',
                        type.priceMinor === null && 'rounded-tl-[0.875rem]',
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
                      {onSale ? (
                        <Link
                          to={checkout(type.id)}
                          className={cn(buttonVariants(), 'self-end lg:ml-auto lg:self-auto')}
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
                <li className="index-card flex flex-col gap-3 rounded-tl-[0.875rem] p-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5 lg:px-5 lg:py-4.5">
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
          {(data.documents.length > 0 || asked) && (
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
                {asked && (
                  <li>
                    <Link to={`${base}#questions`} className={rowLink}>
                      <Trans>Frequently asked questions</Trans>
                    </Link>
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
