import { Trans, useLingui } from '@lingui/react/macro'
import { type LinkedOrder } from '@opos/contract'
import { formatDateTime, isLocale } from '@opos/i18n'
import { CircleCheck } from 'lucide-react'
import { activeLocale } from '../../../shared/lib/i18n'
import { Badge } from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import { lineName } from './summary-step'

type Line = LinkedOrder['lines'][number]

/**
 * Whether every line of an order but what a discount code took off was handed out
 * (docs/specs/0025-account-orders-across-conventions.md, Q5).
 */
export const everythingHandedOut = (lines: readonly Pick<Line, 'kind' | 'handedOutAt'>[]) => {
  const handed = lines.filter((line) => line.kind !== 'discount')
  return handed.length > 0 && handed.every((line) => line.handedOutAt !== null)
}

/**
 * Whether an order tells what was handed out of it: one with its QR code, which a paid order the
 * account still holds has; nothing is handed out of a test order
 * (docs/specs/0025-account-orders-across-conventions.md, Q5-Q6).
 */
export const showsHandOuts = (order: Pick<LinkedOrder, 'qrCode' | 'test'>) =>
  order.qrCode !== null && !order.test

/** Says of an order that everything of it was handed out. */
export function EverythingPickedUp() {
  return (
    <Badge variant="secondary">
      <CircleCheck data-icon="inline-start" aria-hidden />
      <Trans>Everything picked up</Trans>
    </Badge>
  )
}

/**
 * The lines of a placed order with their amounts and its total, as its buyer reads them: what a
 * discount code took off is a line of its own, under the code. Given the convention's time zone,
 * each line also tells what was handed out of it at the edition and when, what is still to pick
 * up standing apart (docs/specs/0025-account-orders-across-conventions.md, Q3); the caller gives
 * it only for an order that shows its hand-outs.
 */
export function OrderLines({
  lines,
  totalMinor,
  currency,
  handOuts,
}: Pick<LinkedOrder, 'lines' | 'totalMinor' | 'currency'> & {
  handOuts?: { timeZone: string }
}) {
  const { t } = useLingui()
  const money = useMoney(currency)
  const nameOf = (line: Line) => {
    const code = line.name.toUpperCase()
    return line.kind === 'discount' ? t`Discount code ${code}` : lineName(line)
  }
  const whole = handOuts && everythingHandedOut(lines)

  return (
    <div className="flex flex-col gap-2">
      {whole && <EverythingPickedUp />}
      <table className="w-full text-left">
        <caption className="sr-only">
          <Trans>What the order holds</Trans>
        </caption>
        <tbody>
          {lines.map((line, index) => (
            // A placed order's lines never change place.
            <tr key={index}>
              <th scope="row" className="py-1 pr-2 align-top font-normal">
                {nameOf(line)}
                {handOuts && line.kind !== 'discount' && (
                  <HandOut line={line} timeZone={handOuts.timeZone} />
                )}
              </th>
              <td className="py-1 text-right align-top whitespace-nowrap">
                {money(line.amountMinor)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t font-semibold">
            <th scope="row" className="py-2 pr-2">
              <Trans>Total</Trans>
            </th>
            <td className="py-2 text-right whitespace-nowrap">{money(totalMinor)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/**
 * What was handed out of a line, and when, in the convention's time zone; never who handed it
 * out. A ticket's hand-out is its entry, with its perks.
 */
function HandOut({ line, timeZone }: { line: Line; timeZone: string }) {
  const { i18n } = useLingui()
  if (line.handedOutAt === null) {
    return line.kind === 'ticket' ? (
      <span className="text-muted-foreground block text-caption">
        <Trans>Not used at the entrance yet</Trans>
      </span>
    ) : (
      <span className="block">
        <Badge variant="outline">
          <Trans>To pick up</Trans>
        </Badge>
      </span>
    )
  }
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const when = formatDateTime(new Date(line.handedOutAt), locale, timeZone)
  return (
    <span className="text-muted-foreground flex items-center gap-1 text-caption">
      <CircleCheck aria-hidden className="size-3.5 shrink-0" />
      {line.kind === 'ticket' ? <Trans>Entered {when}</Trans> : <Trans>Picked up {when}</Trans>}
    </span>
  )
}
