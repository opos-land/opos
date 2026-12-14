import { type Offer } from '@opos/contract'
import { type Draft } from './checkout'

// The merchandise of an order as the merch step chooses it
// (docs/specs/0004-checkout-and-orders.md, C12-C13): a value on each axis of an item names its
// variant, and each variant chosen is a line of its own.

type Item = Offer['items'][number]
type Lines = Draft['items']

/** The value chosen on each axis of an item, by the axis's id; an axis with none is left out. */
export type Picked = Readonly<Record<string, string>>

/** How many of an item the lines of an order hold, across its variants. */
export function heldOfItem(item: Item, lines: Lines) {
  const own = new Set(item.variants.map((variant) => variant.id))
  return lines
    .filter((line) => own.has(line.variantId))
    .reduce((sum, line) => sum + line.quantity, 0)
}

/**
 * Whether a value of the axis at `at` can be chosen beside the values chosen on the axes before
 * it: a variant that holds them all has something left to sell.
 */
export function valueOpen(item: Item, at: number, valueId: string, picked: Picked) {
  const before = item.axes.slice(0, at).flatMap((axis) => picked[axis.id] ?? [])
  return item.variants.some(
    (variant) =>
      variant.maxQuantity > 0 &&
      variant.valueIds.includes(valueId) &&
      before.every((held) => variant.valueIds.includes(held)),
  )
}

/** The variant the values chosen name, once one is chosen on every axis of the item. */
export function chosenVariant(item: Item, picked: Picked) {
  const values = item.axes.map((axis) => picked[axis.id])
  if (values.some((value) => value === undefined)) return undefined
  return item.variants.find((variant) => values.every((value) => variant.valueIds.includes(value!)))
}

/**
 * How many more of a variant an order can take: what is left of it for one order beside what the
 * order holds of it, and what the item's limit an order leaves beside all its variants.
 */
export function roomFor(item: Item, variantId: string, lines: Lines) {
  const variant = item.variants.find((held) => held.id === variantId)
  if (!variant) return 0
  const ofVariant = lines.find((line) => line.variantId === variantId)?.quantity ?? 0
  return Math.max(
    0,
    Math.min(variant.maxQuantity - ofVariant, item.perOrderLimit - heldOfItem(item, lines)),
  )
}

/**
 * The values of a choice still open, axis by axis, each against the ones kept before it: a value
 * the offer let go of since it was chosen, as of a variant sold out or hidden, counts as none.
 */
export function openPicks(item: Item, picked: Picked): Picked {
  return item.axes.reduce<Picked>((kept, axis, at) => {
    const value = picked[axis.id]
    return value && valueOpen(item, at, value, kept) ? { ...kept, [axis.id]: value } : kept
  }, {})
}

/** The lines with a quantity of a variant added: to its line where it has one, else as a new one. */
export function addLine(lines: Lines, variantId: string, quantity: number): Lines {
  return lines.some((line) => line.variantId === variantId)
    ? lines.map((line) =>
        line.variantId === variantId ? { ...line, quantity: line.quantity + quantity } : line,
      )
    : [...lines, { variantId, quantity }]
}
