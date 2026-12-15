import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { checkoutPath, editionPath } from '../../../shared/config/routes'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  linkClass,
  FormSkeleton,
  PageSkeleton,
  NotFoundView,
} from '../../../shared/ui'
import { PreviewNotice, usePreviewEdition, usePreviewParts } from '../../preview'
import { conventionOptions, questionsOptions } from '../api/shop'
import { SellerBand, SellerMissing } from '../components/seller-band'
import { hasMomentToChoose, PreviewMoment } from '../components/preview-moment'
import { ShopView } from '../components/shop-view'
import { checkoutStart, useShownOffer } from '../hooks/use-shown-offer'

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

  return (
    <ShopView
      tenantSlug={tenantSlug}
      offer={data}
      preview={shown.preview}
      notice={
        <PreviewNotice
          unpublished={unpublished}
          shopClosed={shown.preview && !data.open}
          testing={shown.preview && data.testing}
        />
      }
      // The choice of the moment names it here, where the checkout's notice does.
      moment={
        shown.preview &&
        hasMomentToChoose(shown.offer) &&
        convention.data && (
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
        )
      }
      below={
        // docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R4 and R5: the seller is named
        // here as on every page of the shop; a preview without one says its details are incomplete.
        data.seller ? (
          <SellerBand tenantSlug={tenantSlug} seller={data.seller} documents={data.documents} />
        ) : (
          shown.preview && <SellerMissing />
        )
      }
      back={
        <Link to={base} className={linkClass}>
          <Trans>Back to the edition</Trans>
        </Link>
      }
      checkout={(ticketType) =>
        checkoutPath(tenantSlug, editionSlug, checkoutStart(ticketType, shown))
      }
      questions={asked ? { to: `${base}#questions` } : null}
    />
  )
}
