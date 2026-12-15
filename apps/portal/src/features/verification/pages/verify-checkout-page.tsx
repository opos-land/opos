import { Trans, useLingui } from '@lingui/react/macro'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { Blocks, ErrorMessage, FormSkeleton, PageSkeleton, Skeleton } from '../../../shared/ui'
import { PictureSource } from '../../preview'
import { Checkout } from '../../shop'
import { LinkNotWorking } from '../components/link-not-working'
import { VerificationNotice } from '../components/verification-notice'
import { useVerification } from '../hooks/use-verification'
import { pictureSourceOf, verifyShopPath } from '../model/links'

/** The ticket type the address asks for: an identifier, `none` for merchandise alone, or nothing. */
const asked = (value: string | null) =>
  value === null ? undefined : value === 'none' ? null : value

/**
 * The checkout under a shop's verification link (docs/specs/0030-shop-verification-link.md,
 * V5-V8): the buyers' checkout walked to the Summary, where the sentence that the shop does not
 * sell yet stands in place of the order. No account is asked, no discount code is priced, and what
 * the tab keeps of it is kept apart from a buyer's and from an org's preview.
 */
export function VerifyCheckoutPage() {
  const { t } = useLingui()
  usePageTitle(t`Shop verification`)
  const link = useVerification()
  const [params] = useSearchParams()
  const token = link.status === 'ready' ? link.token : null
  const pictures = useMemo(() => (token === null ? null : pictureSourceOf(token)), [token])

  if (link.status === 'broken') return <LinkNotWorking />
  if (link.status === 'error') return <ErrorMessage error={link.error} />
  if (link.status === 'pending' || pictures === null) {
    return (
      <PageSkeleton
        title={<Trans>Checkout</Trans>}
        width="wide"
        extra={
          <Blocks>
            <Skeleton data-slot="skeleton-extra" className="h-5 w-40" />
          </Blocks>
        }
      >
        <FormSkeleton fields={3} />
      </PageSkeleton>
    )
  }
  const { convention, edition, offer } = link.data
  const ticketType = params.get('ticketType')

  return (
    <PictureSource value={pictures}>
      <Checkout
        // Another edition, or another ticket type asked for, begins the checkout anew from what the tab kept.
        key={`verify:${edition.id}:${ticketType ?? ''}`}
        tenantSlug={convention.slug}
        editionSlug={edition.slug}
        editionId={edition.id}
        timeZone={convention.timezone}
        offer={offer}
        preview
        shop={verifyShopPath(link.token)}
        unpublished={false}
        account={null}
        wanted={asked(ticketType)}
        verification={{ notice: <VerificationNotice /> }}
      />
    </PictureSource>
  )
}
