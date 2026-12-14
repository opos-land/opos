import { plural } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { cn } from 'cn'
import { useState } from 'react'
import { env } from '../../../shared/config/env'
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  FormattedText,
  FormField,
  linkClass,
  NativeSelect,
  NativeSelectOption,
  Notice,
  OptionPills,
  PictureGallery,
} from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import { type Draft, offeredItems } from '../model/checkout'
import {
  addLine,
  chosenVariant,
  heldOfItem,
  openPicks,
  type Picked,
  roomFor,
  valueOpen,
} from '../model/merch'
import { merchandiseFileUrl } from '../model/files'
import { usePictureUrls } from '../../preview'

type Item = Offer['items'][number]
type Variant = Item['variants'][number]

/** The labels of a variant's values, in the order of its item's axes. */
const labelsOf = (item: Item, variant: Variant) =>
  item.axes.flatMap(
    (axis) => axis.values.find((value) => variant.valueIds.includes(value.id))?.label ?? [],
  )

/**
 * One item of the merch step: its name, price, description and pictures, a choice of a value on
 * each of its axes, each value open only while a variant with it and the values before is left,
 * and a quantity up to what the item's limit an order and the variant's stock leave beside the
 * order. A variant added again adds to its line. The limit an order stands under the choice, and
 * once the order holds it, or all of the variant chosen, a sentence says so in place of what
 * could not be pressed.
 */
function ItemCard({
  item,
  tenantSlug,
  lines,
  ranOut,
  ordered,
  money,
  setLines,
}: {
  item: Item
  tenantSlug: string
  /** The lines of the whole order. */
  lines: Draft['items']
  ranOut: string | null
  /** Whether the order "Buy more" adds to holds the item already: it may be ordered again. */
  ordered: boolean
  money: (amountMinor: number) => string
  setLines: (lines: Draft['items']) => void
}) {
  const { t } = useLingui()
  const [picked, setPicked] = useState<Picked>({})
  const [quantity, setQuantity] = useState(1)
  const [missing, setMissing] = useState(false)
  // What was added last, and how many times something was: each addition a node of its own.
  const [added, setAdded] = useState({ said: '', times: 0 })
  const own = new Set(item.variants.map((variant) => variant.id))
  const taken = lines.filter((line) => own.has(line.variantId))
  const soldOut = item.variants.every((variant) => variant.maxQuantity === 0)
  // A value the offer let go of since it was chosen, as of a variant sold out meanwhile, is none.
  const open = openPicks(item, picked)
  const variant = chosenVariant(item, open)
  const limit = item.perOrderLimit
  const itemFull = heldOfItem(item, lines) >= limit
  const room = variant
    ? roomFor(item, variant.id, lines)
    : Math.max(0, item.perOrderLimit - heldOfItem(item, lines))
  const variantFull = variant !== undefined && room === 0
  const charts = item.axes.flatMap((axis) =>
    axis.values.flatMap((value) => (value.sizeChart ? [{ ...value, chart: value.sizeChart }] : [])),
  )
  // The pictures and the size charts, each from its public URL, or read with the session for
  // an edition not published yet (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md,
  // P4): a picture shows once both of its sizes are read, a chart once it is.
  const urls = usePictureUrls(
    'merchandise',
    [
      ...item.pictures.flatMap(({ fileId }) => [
        { fileId, variant: 'small' as const },
        { fileId, variant: 'large' as const },
      ]),
      ...charts.map(({ chart }) => ({ fileId: chart.fileId, variant: 'large' as const })),
    ],
    ({ fileId, variant }) => merchandiseFileUrl(env.VITE_API_URL, tenantSlug, fileId, variant),
  )
  const pictures = item.pictures.flatMap(({ width, height }, at) => {
    const [small, large] = [urls[at * 2], urls[at * 2 + 1]]
    return small && large ? [{ small, large, width, height }] : []
  })
  const chartUrl = (at: number) => urls[item.pictures.length * 2 + at]
  const nameOf = (held: Variant) => {
    const labels = labelsOf(item, held).join(', ')
    return labels ? `${item.name} (${labels})` : item.name
  }

  /** Chooses a value of an axis, and lets go of a later one that no longer fits the choice. */
  const pick = (at: number, valueId: string) => {
    const next: Record<string, string> = { ...open, [item.axes[at]!.id]: valueId }
    for (const [later, axis] of item.axes.entries()) {
      const held = next[axis.id]
      if (later > at && held && !valueOpen(item, later, held, next)) delete next[axis.id]
    }
    setPicked(next)
    setQuantity(1)
  }

  const add = () => {
    if (!variant) return setMissing(true)
    setMissing(false)
    const count = Math.min(quantity, room)
    const name = nameOf(variant)
    setLines(addLine(lines, variant.id, count))
    const said = t`Added to your order: ${count} × ${name}`
    setAdded(({ times }) => ({ said, times: times + 1 }))
    setQuantity(1)
  }

  return (
    <li className="flex flex-col">
      <p className={cn('index-tab text-subheading', soldOut && 'text-muted-foreground')}>
        {money(item.amountMinor)}
      </p>
      <div className="index-card flex flex-col gap-4 p-4 lg:p-5">
        {item.pictures.length > 0 && (
          <div className="flex flex-col gap-2">
            {pictures.length > 0 && (
              <PictureGallery name={item.name} pictures={pictures} layout="featured" />
            )}
            {item.picturesIllustrative && (
              <p className="text-muted-foreground text-body">
                <Trans>The pictures are illustrative: the item may differ in details.</Trans>
              </p>
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-heading">{item.name}</h3>
          {ordered && (
            <p className="text-body font-medium">
              <Trans>Already ordered. You can order it again.</Trans>
            </p>
          )}
          {item.description && <FormattedText text={item.description} />}
          {charts.map((value, at) => (
            <Dialog key={value.id}>
              <DialogTrigger className={cn(linkClass, 'text-body self-start')}>
                {charts.length > 1 ? t`Size chart: ${value.label}` : t`Size chart`}
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogTitle>{t`Size chart: ${value.label}`}</DialogTitle>
                <img
                  src={chartUrl(at)}
                  alt={t`The size chart of ${item.name}, ${value.label}`}
                  width={value.chart.width}
                  height={value.chart.height}
                  className="h-auto w-full"
                />
              </DialogContent>
            </Dialog>
          ))}

          {soldOut ? (
            <p className="text-muted-foreground font-semibold">
              <Trans>Sold out</Trans>
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {itemFull ? (
                <Notice>
                  <Trans>
                    Your order holds as many of this item as one order takes. Remove one from the
                    list below to choose again.
                  </Trans>
                </Notice>
              ) : (
                <>
                  {item.axes.map((axis, at) => (
                    <OptionPills
                      key={axis.id}
                      legend={axis.name}
                      value={open[axis.id] ?? null}
                      onChange={(valueId) => pick(at, valueId)}
                      error={missing && !open[axis.id] ? t`Choose one.` : undefined}
                      choices={axis.values
                        .filter((value) =>
                          item.variants.some((held) => held.valueIds.includes(value.id)),
                        )
                        .map((value) => ({
                          value: value.id,
                          label: value.label,
                          unavailable: !valueOpen(item, at, value.id, open),
                        }))}
                    />
                  ))}
                  {variantFull ? (
                    <Notice>
                      <Trans>Your order holds all of this variant there is to order.</Trans>
                    </Notice>
                  ) : (
                    <div className="flex flex-wrap items-end gap-2.5">
                      {/* A field fills its line: the quantity keeps the width of a number. */}
                      <div className="w-26">
                        <FormField label={t`Quantity`}>
                          {(control) => (
                            <NativeSelect
                              {...control}
                              aria-label={t`Quantity of ${item.name}`}
                              value={Math.min(quantity, Math.max(room, 1))}
                              onChange={(event) => setQuantity(Number(event.target.value))}
                            >
                              {Array.from(
                                { length: Math.max(room, 1) },
                                (_, index) => index + 1,
                              ).map((n) => (
                                <NativeSelectOption key={n} value={n}>
                                  {n}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                          )}
                        </FormField>
                      </div>
                      <Button type="button" variant="outline" onClick={add}>
                        <Trans>Add to the order</Trans>
                      </Button>
                    </div>
                  )}
                </>
              )}
              <p className="text-muted-foreground">
                {plural(limit, { one: 'Up to # per order.', other: 'Up to # per order.' })}
              </p>
            </div>
          )}
          {/* What was added is read out, the same words again too, as a new node; the line it
              went to shows it below. */}
          <p aria-live="polite" className="sr-only">
            {added.said && <span key={added.times}>{added.said}</span>}
          </p>
        </div>

        {taken.length > 0 && (
          <ul className="flex flex-col gap-1.5" aria-label={t`In your order: ${item.name}`}>
            {taken.map((line) => {
              const held = item.variants.find((other) => other.id === line.variantId)
              const name = held ? nameOf(held) : item.name
              return (
                <li
                  key={line.variantId}
                  className="bg-tint flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg py-0.5 pr-1 pl-3 font-semibold"
                >
                  <span>
                    {line.quantity} × {name}
                  </span>
                  {ranOut === line.variantId && (
                    <strong className="text-destructive">
                      <Trans>It ran out while you were ordering.</Trans>
                    </strong>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={t`Remove ${name}`}
                    className="text-primary font-bold"
                    onClick={() =>
                      setLines(lines.filter((other) => other.variantId !== line.variantId))
                    }
                  >
                    <Trans>Remove</Trans>
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}

/**
 * The merch step (docs/specs/0004-checkout-and-orders.md, C11-C13): the pre-order notice while a
 * deadline is set, and each item offered. What the ticket includes is said on the first step.
 */
export function MerchStep({
  offer,
  draft,
  tenantSlug,
  ranOut,
  preorderDeadline,
  change,
}: {
  offer: Offer
  draft: Draft
  tenantSlug: string
  /** The variant that ran out since it was chosen, marked for the buyer. */
  ranOut: string | null
  /** The pre-order deadline, written in the convention's time zone; null while none is set. */
  preorderDeadline: string | null
  change: (changes: Partial<Draft>) => void
}) {
  const money = useMoney(offer.currency)

  return (
    <div className="flex flex-col gap-4">
      {preorderDeadline && (
        <Notice>
          <Trans>
            Order merchandise by {preorderDeadline} to be sure of getting it. After that it sells
            only while stock lasts.
          </Trans>
        </Notice>
      )}
      <ul className="flex flex-col gap-6 lg:gap-7">
        {offeredItems(offer, draft).map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            tenantSlug={tenantSlug}
            lines={draft.items}
            ranOut={ranOut}
            ordered={draft.extending?.itemIds.includes(item.id) ?? false}
            money={money}
            setLines={(items) => change({ items })}
          />
        ))}
      </ul>
    </div>
  )
}
