import { Trans, useLingui } from '@lingui/react/macro'
import { type LinkedOrder } from '@opos/contract'
import { formatDateTime, isLocale } from '@opos/i18n'
import { type ReactNode } from 'react'
import { activeLocale } from '../../../shared/lib/i18n'
import { Section } from '../../../shared/ui'
import { ORDER_STATUS_LABELS } from '../model/order-status'
import { OrderLines, showsHandOuts } from './order-lines'
import { OrderQrCode } from './order-qr-code'
import { TestOrderNotice } from './test-order-notice'

type ShownOrder = Pick<
  LinkedOrder,
  | 'number'
  | 'status'
  | 'placedAt'
  | 'test'
  | 'qrCode'
  | 'lines'
  | 'totalMinor'
  | 'currency'
  | 'pickupInformation'
>

/**
 * What an order is, on the account's own page of it and on the page its link opens
 * (docs/specs/0025-account-orders-across-conventions.md, A10 and Q9): its status and day, its QR
 * code while it has one, its lines with what was handed out of them, and where merchandise is
 * picked up while an item waits. Dates are told in the convention's time zone.
 */
export function OrderBody({
  order,
  timeZone,
  holderName = '',
  carrying = [order.number],
  children,
}: {
  order: ShownOrder
  timeZone: string
  /** Whom the order is for, which the account's own page tells and an order link never does. */
  holderName?: string
  /** The orders its QR code carries, named under it when there are several (Q2). */
  carrying?: string[]
  /** What the page tells besides, under the order's details. */
  children?: ReactNode
}) {
  const { i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const placed = formatDateTime(new Date(order.placedAt), locale, timeZone, { dateStyle: 'long' })

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">
          <Trans>Status</Trans>
        </dt>
        <dd className="font-medium">{i18n._(ORDER_STATUS_LABELS[order.status])}</dd>
        <dt className="text-muted-foreground">
          <Trans>Placed</Trans>
        </dt>
        <dd>{placed}</dd>
        {/* Nobody has to be named: an order with no name says nothing of it. */}
        {holderName !== '' && (
          <>
            <dt className="text-muted-foreground">
              <Trans context="whom an order is for">For</Trans>
            </dt>
            <dd>{holderName}</dd>
          </>
        )}
      </dl>
      {order.test && <TestOrderNotice />}
      {children}
      {order.qrCode && (
        <Section title={<Trans>Your QR code</Trans>}>
          <OrderQrCode numbers={carrying} code={order.qrCode} captioned={carrying.length > 1} />
        </Section>
      )}
      <Section title={<Trans>What the order holds</Trans>}>
        <OrderLines
          lines={order.lines}
          totalMinor={order.totalMinor}
          currency={order.currency}
          handOuts={showsHandOuts(order) ? { timeZone } : undefined}
        />
      </Section>
      {/* Q8: where merchandise is picked up, while an item of the order waits. */}
      {order.pickupInformation && (
        <Section title={<Trans>Picking up merchandise</Trans>}>
          <p className="whitespace-pre-line">{order.pickupInformation}</p>
        </Section>
      )}
    </>
  )
}
