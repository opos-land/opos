import { type Offer } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { addLine, chosenVariant, heldOfItem, openPicks, roomFor, valueOpen } from './merch'

type Item = Offer['items'][number]

// A shirt of two cuts and two sizes: the women's L is out, the men's M does not exist.
const item: Item = {
  id: 'shirt',
  name: 'T-shirt',
  description: '',
  amountMinor: 8000,
  perOrderLimit: 5,
  picturesIllustrative: false,
  pictures: [],
  axes: [
    {
      id: 'cut',
      name: 'Cut',
      values: [
        { id: 'women', label: 'Women', sizeChart: null },
        { id: 'men', label: 'Men', sizeChart: null },
      ],
    },
    {
      id: 'size',
      name: 'Size',
      values: [
        { id: 'm', label: 'M', sizeChart: null },
        { id: 'l', label: 'L', sizeChart: null },
      ],
    },
  ],
  variants: [
    { id: 'women-m', valueIds: ['women', 'm'], maxQuantity: 5 },
    { id: 'women-l', valueIds: ['women', 'l'], maxQuantity: 0 },
    { id: 'men-l', valueIds: ['men', 'l'], maxQuantity: 2 },
  ],
}

describe('the merchandise of an order', () => {
  it('opens a value only where a variant with it and the values chosen before is left', () => {
    expect(valueOpen(item, 0, 'women', {})).toBe(true)
    expect(valueOpen(item, 0, 'men', {})).toBe(true)
    // What the second axis offers follows the first.
    expect(valueOpen(item, 1, 'l', { cut: 'women' })).toBe(false)
    expect(valueOpen(item, 1, 'm', { cut: 'women' })).toBe(true)
    expect(valueOpen(item, 1, 'm', { cut: 'men' })).toBe(false)
    // Nothing chosen before: a value with any variant left is open.
    expect(valueOpen(item, 1, 'l', {})).toBe(true)
    // A first value with no variant left at all is closed.
    const out = { ...item, variants: item.variants.filter((variant) => variant.id !== 'men-l') }
    expect(valueOpen(out, 0, 'men', {})).toBe(false)
  })

  it('keeps of a choice the values still open, a value the offer let go of counting as none', () => {
    expect(openPicks(item, { cut: 'women', size: 'm' })).toEqual({ cut: 'women', size: 'm' })
    // The women's L is sold out: its size is let go, its cut kept.
    expect(openPicks(item, { cut: 'women', size: 'l' })).toEqual({ cut: 'women' })
    // A value no variant has any longer, as one the organizers hid.
    expect(openPicks(item, { cut: 'kids', size: 'm' })).toEqual({ size: 'm' })
  })

  it('names the variant once a value is chosen on every axis', () => {
    expect(chosenVariant(item, { cut: 'women' })).toBeUndefined()
    expect(chosenVariant(item, { cut: 'women', size: 'm' })?.id).toBe('women-m')
    expect(chosenVariant(item, { cut: 'men', size: 'm' })).toBeUndefined()
    // An item without axes is its one variant.
    const pin = { ...item, axes: [], variants: [{ id: 'pin', valueIds: [], maxQuantity: 3 }] }
    expect(chosenVariant(pin, {})?.id).toBe('pin')
  })

  it('leaves room for what the stock and the limit an order allow beside the lines', () => {
    expect(roomFor(item, 'women-m', [])).toBe(5)
    expect(roomFor(item, 'women-m', [{ variantId: 'women-m', quantity: 3 }])).toBe(2)
    // The other variants of the item count against its limit an order.
    expect(roomFor(item, 'women-m', [{ variantId: 'men-l', quantity: 2 }])).toBe(3)
    // The stock left of the variant counts against what the order holds of it.
    expect(roomFor(item, 'men-l', [{ variantId: 'men-l', quantity: 2 }])).toBe(0)
    expect(
      roomFor(item, 'men-l', [
        { variantId: 'women-m', quantity: 4 },
        { variantId: 'other-item', quantity: 9 },
      ]),
    ).toBe(1)
    expect(roomFor(item, 'women-l', [])).toBe(0)
    // A draft kept in the tab may hold more than the stock a fresh offer has left: no room, never
    // less.
    expect(roomFor(item, 'men-l', [{ variantId: 'men-l', quantity: 3 }])).toBe(0)
  })

  it('counts what the order holds of an item, over all its variants', () => {
    expect(
      heldOfItem(item, [
        { variantId: 'women-m', quantity: 4 },
        { variantId: 'men-l', quantity: 1 },
        { variantId: 'x', quantity: 1 },
      ]),
    ).toBe(5)
  })

  it('adds to the line of a variant the order holds, else adds a line', () => {
    const lines = [{ variantId: 'women-m', quantity: 3 }]

    expect(addLine(lines, 'women-m', 2)).toEqual([{ variantId: 'women-m', quantity: 5 }])
    expect(addLine(lines, 'men-l', 1)).toEqual([
      { variantId: 'women-m', quantity: 3 },
      { variantId: 'men-l', quantity: 1 },
    ])
    expect(lines).toEqual([{ variantId: 'women-m', quantity: 3 }])
  })
})
