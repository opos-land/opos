import { Trans, useLingui } from '@lingui/react/macro'
import { type OrderStatus } from '@opos/contract'
import { Badge } from '../../../shared/ui'
import { STATUS_LABELS } from '../model/labels'

/**
 * How loud each status is: the one that waits for an org stands out, in the second color; a paid
 * order is filled with the quiet surface; one that waits for its payment is outlined with a
 * field's edge, and one that is over is outlined and dimmed.
 */
const MARKS: Record<
  OrderStatus,
  { variant: 'default' | 'secondary' | 'outline' | 'destructive'; className?: string }
> = {
  'awaiting-payment': { variant: 'outline', className: 'border-input' },
  paid: { variant: 'secondary' },
  'paid-manual': { variant: 'secondary' },
  expired: { variant: 'outline', className: 'text-muted-foreground' },
  'needs-review': { variant: 'default', className: 'bg-highlight text-highlight-foreground' },
  declined: { variant: 'destructive' },
  canceled: { variant: 'destructive' },
}

/**
 * The mark of a test order, placed while its shop was in test mode: dashed, as an order that
 * sells nothing (docs/specs/0023-test-a-shop-with-a-test-account.md, O4).
 */
export function TestOrderBadge() {
  return (
    <Badge variant="outline" className="border-dashed">
      <Trans>Test order</Trans>
    </Badge>
  )
}

/** The status of an order, named. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useLingui()
  const { variant, className } = MARKS[status]
  return (
    <Badge variant={variant} className={className}>
      {t(STATUS_LABELS[status])}
    </Badge>
  )
}
