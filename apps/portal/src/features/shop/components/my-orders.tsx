import { Trans, useLingui } from '@lingui/react/macro'
import { type MyOrder, type OrderEdition } from '@opos/contract'
import { formatDateTime, isLocale } from '@opos/i18n'
import { cn } from 'cn'
import { useId } from 'react'
import { Link } from 'react-router'
import { editionPath, myOrderPath } from '../../../shared/config/routes'
import { activeLocale } from '../../../shared/lib/i18n'
import {
  Badge,
  ErrorMessage,
  linkClass,
  Loading,
  Section,
  stretchedLinkClass,
} from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import { useMyOrders } from '../hooks/use-my-orders'
import { ORDER_STATUS_LABELS } from '../model/order-status'
import { OrderRowsSkeleton } from './my-orders-skeleton'
import { EverythingPickedUp, everythingHandedOut, showsHandOuts } from './order-lines'

/**
 * The orders of the signed-in account in a convention, on the convention's page
 * (docs/specs/0009-buyer-self-service.md, U1): a short row of each, which opens the order's own
 * page (docs/specs/0025-account-orders-across-conventions.md, A9). A visitor, and an account that
 * bought nothing here, see nothing of it.
 */
export function MyOrders({ tenantSlug, timeZone }: { tenantSlug: string; timeZone: string }) {
  const { signedIn, orders } = useMyOrders(tenantSlug)

  if (!signedIn) return null
  if (orders.isError) return <ErrorMessage error={orders.error} />
  if (!orders.data || orders.data.length === 0) return null
  return (
    <Section title={<Trans>My orders</Trans>}>
      <OrderList orders={orders.data} tenantSlug={tenantSlug} timeZone={timeZone} />
    </Section>
  )
}

/**
 * The account's orders in one edition, on the account's page of its orders
 * (docs/specs/0025-account-orders-across-conventions.md, A2-A3): named by its edition, which it
 * links, and its convention. They come from the convention's list, asked once whatever the number
 * of its editions on the page; an edition none of whose orders it holds is left out.
 */
export function EditionOrders({ edition }: { edition: OrderEdition }) {
  const { tenant } = edition
  const { orders } = useMyOrders(tenant.slug)
  const shown = orders.data?.filter((order) => order.edition.id === edition.id)

  if (shown?.length === 0) return null
  return (
    <Section
      title={
        <Link to={editionPath(tenant.slug, edition.slug)} className={linkClass}>
          {edition.name}
        </Link>
      }
    >
      <p className="text-muted-foreground">{tenant.name}</p>
      {orders.isError ? (
        <ErrorMessage error={orders.error} />
      ) : shown ? (
        <OrderList orders={shown} tenantSlug={tenant.slug} timeZone={tenant.timezone} />
      ) : (
        <Loading>
          <OrderRowsSkeleton />
        </Loading>
      )}
    </Section>
  )
}

function OrderList({
  orders,
  tenantSlug,
  timeZone,
}: {
  orders: MyOrder[]
  tenantSlug: string
  timeZone: string
}) {
  return (
    <ul className="flex flex-col gap-3">
      {orders.map((order) => (
        <OrderRow key={order.id} order={order} tenantSlug={tenantSlug} timeZone={timeZone} />
      ))}
    </ul>
  )
}

/**
 * A short row of an order: its number, its status, its edition and day, whom it is for and its
 * total, and whether everything of it was handed out. The number links the order's own page, which
 * the whole row opens; what it holds, its QR code and what can be done with it are there.
 */
function OrderRow({
  order,
  tenantSlug,
  timeZone,
}: {
  order: MyOrder
  tenantSlug: string
  timeZone: string
}) {
  const { i18n } = useLingui()
  const headingId = useId()
  const money = useMoney(order.currency)
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const { number, holderName } = order
  const editionName = order.edition.name
  const placed = formatDateTime(new Date(order.placedAt), locale, timeZone, { dateStyle: 'long' })
  // Nothing is handed out of a test order, nor told of an order without its QR code.
  const whole = showsHandOuts(order) && everythingHandedOut(order.lines)

  return (
    <li
      aria-labelledby={headingId}
      className="hover:bg-muted/50 relative flex flex-col gap-1 rounded-lg border p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className="font-medium">
          <Link
            to={myOrderPath(tenantSlug, order.id)}
            className={cn('after:rounded-lg', stretchedLinkClass)}
          >
            <Trans>Order {number}</Trans>
          </Link>
        </h3>
        <span className="flex flex-wrap items-baseline gap-2 text-body font-medium">
          {/* docs/specs/0023-test-a-shop-with-a-test-account.md, O4. */}
          {order.test && (
            <Badge variant="outline" className="border-dashed">
              <Trans>Test order</Trans>
            </Badge>
          )}
          {i18n._(ORDER_STATUS_LABELS[order.status])}
        </span>
      </div>
      <p className="text-muted-foreground text-body">
        {/* Nobody has to be named: an order with no name says its edition and its day alone. */}
        {holderName === '' ? (
          <Trans>
            {editionName}, placed {placed}
          </Trans>
        ) : (
          <Trans>
            {editionName}, placed {placed}, for {holderName}
          </Trans>
        )}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{money(order.totalMinor)}</span>
        {whole && <EverythingPickedUp />}
      </div>
    </li>
  )
}
