import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { ErrorMessage, FormSkeleton, linkClass, PageSkeleton } from '../../../shared/ui'
import { SellerBand, ShopView } from '../../shop'
import { LinkNotWorking } from '../components/link-not-working'
import { VerificationNotice } from '../components/verification-notice'
import { useVerification } from '../hooks/use-verification'
import { verifyCheckoutPath, verifyPath } from '../model/links'

/**
 * The shop under a shop's verification link (docs/specs/0030-shop-verification-link.md, V2-V6):
 * the offer the link opens, as buyers read it, with the seller band while the offer names a seller
 * and the provider while it names one. Nothing is chosen but the ticket type: the moment is the
 * first at which one is on sale.
 */
export function VerifyShopPage() {
  const { t } = useLingui()
  usePageTitle(t`Shop verification`)
  const link = useVerification()

  if (link.status === 'broken') return <LinkNotWorking />
  if (link.status === 'error') return <ErrorMessage error={link.error} />
  if (link.status === 'pending') {
    return (
      <PageSkeleton title={<Trans>Shop</Trans>} width="wide">
        <FormSkeleton fields={2} action={false} />
      </PageSkeleton>
    )
  }
  const { token, data } = link
  const { convention, offer, parts } = data

  return (
    <ShopView
      tenantSlug={convention.slug}
      offer={offer}
      preview
      notice={<VerificationNotice />}
      below={
        offer.seller && (
          <SellerBand
            tenantSlug={convention.slug}
            seller={offer.seller}
            documents={offer.documents}
          />
        )
      }
      back={
        <Link to={verifyPath(token)} className={linkClass}>
          <Trans>Back to the edition</Trans>
        </Link>
      }
      checkout={(ticketType) => verifyCheckoutPath(token, ticketType)}
      questions={
        parts.questions.length > 0 ? { to: verifyPath(token), state: { part: 'questions' } } : null
      }
    />
  )
}
