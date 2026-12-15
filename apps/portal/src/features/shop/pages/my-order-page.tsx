import { Trans, useLingui } from '@lingui/react/macro'
import { type MyOrder } from '@opos/contract'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { checkoutPath, editionPath, MY_ORDERS_PATH } from '../../../shared/config/routes'
import { errorCode, isNotFound } from '../../../shared/lib/errors'
import { notifyFailure } from '../../../shared/lib/notify'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Button,
  ErrorMessage,
  NotFoundView,
  Page,
  PageSkeleton,
  ActionSkeleton,
  callToActionClass,
  linkClass,
  secondaryActionClass,
} from '../../../shared/ui'
import { conventionOptions, payNow } from '../api/shop'
import { useMyOrders } from '../hooks/use-my-orders'
import { OrderBody } from '../components/order-body'
import { OrderBodySkeleton } from '../components/order-body-skeleton'
import { SellerBand } from '../components/seller-band'
import { leaveTo } from '../model/leave'

/**
 * `/account/orders/:tenantSlug/:orderId`: one order of the signed-in account, opened from a row of
 * its orders (docs/specs/0025-account-orders-across-conventions.md, A9-A11). It is read from the
 * convention's list of the account's orders, as the rows are, so an order the account does not
 * hold is not found. The convention gives the time zone its dates are told in.
 */
export function MyOrderPage() {
  const { t } = useLingui()
  const { tenantSlug = '', orderId = '' } = useParams()
  const { orders } = useMyOrders(tenantSlug)
  const convention = useQuery(conventionOptions(tenantSlug))
  const order = orders.data?.find((entry) => entry.id === orderId)
  const number = order?.number
  usePageTitle(number === undefined ? undefined : t`Order ${number}`)

  const failed = orders.error ?? convention.error
  if (failed) return isNotFound(failed) ? <NotFoundView /> : <ErrorMessage error={failed} />
  if (!orders.data || !convention.data) {
    return (
      // The way back is known before the order; the order's number, edition and action are not.
      <PageSkeleton lead back={<BackToOrders />} actions={<ActionSkeleton />}>
        <OrderBodySkeleton holder />
      </PageSkeleton>
    )
  }
  if (!order) return <NotFoundView />
  return (
    <OrderDetails
      order={order}
      // The account's other orders on the same code: one bought with "Buy more" carries the code
      // of the order it adds to (Q2).
      carrying={
        order.qrCode ? orders.data.filter((entry) => entry.qrCode === order.qrCode) : [order]
      }
      tenantSlug={tenantSlug}
      timeZone={convention.data.timezone}
      onChanged={() => void orders.refetch()}
    />
  )
}

/** The way back from an order to the account's orders. */
function BackToOrders() {
  return (
    <Link to={MY_ORDERS_PATH} className={linkClass}>
      <Trans>My orders</Trans>
    </Link>
  )
}

function OrderDetails({
  order,
  carrying,
  tenantSlug,
  timeZone,
  onChanged,
}: {
  order: MyOrder
  carrying: MyOrder[]
  tenantSlug: string
  timeZone: string
  onChanged: () => void
}) {
  const { number, holderName, edition, seller } = order

  const pay = useMutation({
    mutationFn: () => payNow(tenantSlug, edition.id, order.id),
    // The buyer leaves for the provider, or the page says what became of the order.
    meta: { success: false, failure: false },
    onSuccess: ({ redirectUrl }) => leaveTo(redirectUrl),
    onError: (error) => {
      const code = errorCode(error)
      // Paid or expired meanwhile: the status says so once the order is read again.
      if (code === 'order.already-paid' || code === 'order.hold-ended') onChanged()
      else notifyFailure(error)
    },
  })

  // docs/specs/0009-buyer-self-service.md, U2-U3: a paid order offers more for the same ticket
  // while its email is the account's; an unpaid one within its hold, as the shop judged it when
  // the order was last read, "Pay now". Its QR code is on this page, and is sent again at its
  // org's asking alone (docs/specs/0025-account-orders-across-conventions.md, A12).
  const actions = (order.payable || order.bought) && (
    <>
      {order.payable && (
        <Button className={callToActionClass} onClick={() => pay.mutate()} disabled={pay.isPending}>
          <Trans>Pay now</Trans>
        </Button>
      )}
      {order.bought && (
        <Link
          to={checkoutPath(tenantSlug, edition.slug, { extends: order.id })}
          className={secondaryActionClass}
        >
          <Trans>Buy more</Trans>
        </Link>
      )}
    </>
  )

  return (
    <Page
      title={<Trans>Order {number}</Trans>}
      back={<BackToOrders />}
      below={
        // docs/specs/0029-seller-details-on-the-shops-pages.md, R1 and R6: none of a test order.
        seller && (
          <SellerBand tenantSlug={tenantSlug} seller={seller} documents={seller.documents} />
        )
      }
      lead={
        <Link to={editionPath(tenantSlug, edition.slug)} className={linkClass}>
          {edition.name}
        </Link>
      }
      actions={actions}
    >
      <OrderBody
        order={order}
        timeZone={timeZone}
        holderName={holderName}
        // The account's orders on the same code: one bought with "Buy more" carries the code of
        // the order it adds to (Q2).
        carrying={carrying.map((entry) => entry.number)}
      >
        {order.status === 'awaiting-payment' && !order.payable && (
          <p>
            <Trans>
              The time to pay for this order has ended. Nothing was charged: start a new order in
              the shop.
            </Trans>
          </p>
        )}
      </OrderBody>
    </Page>
  )
}
