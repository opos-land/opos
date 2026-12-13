import { Trans, useLingui } from '@lingui/react/macro'
import { useQueries, useQuery } from '@tanstack/react-query'
import { usePageTitle } from '../../../shared/lib/page-title'
import { ErrorMessage, Loading, Page, PageSkeleton } from '../../../shared/ui'
import { myOrdersOptions, orderEditionsOptions } from '../api/shop'
import { EditionOrders } from '../components/my-orders'
import { EditionOrdersSkeleton } from '../components/my-orders-skeleton'

/**
 * `/account/orders`: the account's orders in every convention, grouped by edition, the edition of
 * its latest order first (docs/specs/0025-account-orders-across-conventions.md). Where they are
 * is found across conventions; each convention's orders are then read in it, as its own page
 * reads them, with the same QR code, hand-outs and actions.
 */
export function MyOrdersPage() {
  const { t } = useLingui()
  usePageTitle(t`My orders`)
  const editions = useQuery(orderEditionsOptions())
  // Each convention's orders are read once, whatever the number of its groups; the page announces
  // one wait while any of them is read, and the groups draw their rows meanwhile.
  const conventions = [...new Set(editions.data?.map((edition) => edition.tenant.slug))]
  const reading = useQueries({
    queries: conventions.map((slug) => myOrdersOptions(slug)),
    combine: (results) => results.some((result) => result.isPending),
  })

  // The title and the lead need no data: the wait draws them as the page does. The portal's
  // header leads to the account, and back here from anywhere.
  const title = <Trans>My orders</Trans>
  const lead = <Trans>From every convention, by edition, the latest first.</Trans>

  if (editions.isError) return <ErrorMessage error={editions.error} />
  if (editions.isPending) {
    return (
      <PageSkeleton title={title} lead={lead} back={false}>
        <EditionOrdersSkeleton />
      </PageSkeleton>
    )
  }
  return (
    <Page title={title} lead={lead}>
      {editions.data.length === 0 ? (
        <>
          <p>
            <Trans>You have no orders yet.</Trans>
          </p>
          <p>
            <Trans>
              Orders you place while signed in, or pay for with your account’s email address, show
              up here.
            </Trans>
          </p>
        </>
      ) : (
        <Loading active={reading}>
          {editions.data.map((edition) => (
            <EditionOrders key={edition.id} edition={edition} />
          ))}
        </Loading>
      )}
    </Page>
  )
}
