import { MAX_ITEM_VARIANTS, MAX_MERCHANDISE_IMAGE_SIZE, type MerchandiseItem } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { parseMoney } from '@opos/i18n'
import {
  axesBody,
  axesFields,
  axesKey,
  EMPTY_ITEM,
  imageProblem,
  itemBody,
  itemFields,
  knownVariants,
  stockWrites,
  takenByAxes,
  variantGrid,
  variantsKey,
  variantsPlan,
} from './merchandise'

const value = (id: string, label: string) => ({ id, label, sizeChart: null })
const shirt = (variants: MerchandiseItem['variants'] = []): MerchandiseItem => ({
  id: 'shirt',
  editionId: 'edition',
  name: 'T-shirt',
  description: '',
  amountMinor: 8000,
  perOrderLimit: 5,
  picturesIllustrative: false,
  position: 1,
  hidden: false,
  axes: [
    { id: 'cut', name: 'Cut', values: [value('w', "Women's"), value('m', "Men's")] },
    { id: 'size', name: 'Size', values: [value('s', 'S'), value('l', 'L')] },
  ],
  variants,
  pictures: [],
})
const variant = (id: string, valueIds: string[], stock: number | null = 0, hidden = false) => ({
  id,
  valueIds,
  stock,
  hidden,
})

// Three axes of 30 values: 27,000 combinations, the most the contract lets an item have.
const grid27000 = Array.from({ length: 3 }, (_, axis) => ({
  id: `axis-${axis}`,
  name: `Axis ${axis}`,
  values: Array.from({ length: 30 }, (_, index) => value(`${axis}-${index}`, `Value ${index}`)),
}))

const variantRows = (item: MerchandiseItem) => {
  const { count, rowAt } = variantGrid(item)
  return Array.from({ length: count }, (_, index) => rowAt(index))
}

describe('the variants of an item, as their editor lists them', () => {
  it('number the combinations axis by axis, the last axis changing fastest', () => {
    const item = { ...shirt([variant('one', ['2-3', '0-29', '1-0'], 12)]), axes: grid27000 }
    const grid = variantGrid(item)

    expect(grid.count).toBe(27000)
    // Value 29 of the first axis, 0 of the second, 3 of the third: 29 × 900 + 0 × 30 + 3.
    expect(grid.rowAt(26103)).toMatchObject({
      valueIds: ['0-29', '1-0', '2-3'],
      labels: ['Value 29', 'Value 0', 'Value 3'],
      exists: true,
      stock: '12',
    })
    expect(grid.rowAt(26999)).toMatchObject({ valueIds: ['0-29', '1-29', '2-29'], exists: false })
    expect([...grid.stored.keys()]).toEqual([26103])
  })

  it('leave out a variant that is not one value of each axis', () => {
    const rows = variantRows(
      shirt([variant('extra', ['w', 's', 'x'], 4), variant('unknown', ['w', 'gone'], 5)]),
    )

    expect(rows.filter((row) => row.exists)).toEqual([])
  })

  it('are every combination of one value of each axis, in the order of the axes', () => {
    const rows = variantRows(shirt())

    expect(rows.map((row) => row.labels)).toEqual([
      ["Women's", 'S'],
      ["Women's", 'L'],
      ["Men's", 'S'],
      ["Men's", 'L'],
    ])
    expect(rows.every((row) => !row.exists && row.stock === '0' && !row.unlimited)).toBe(true)
  })

  it('show which exist, with the stock each holds', () => {
    const rows = variantRows(
      shirt([variant('v1', ['s', 'w'], 12), variant('v2', ['m', 'l'], null, true)]),
    )

    expect(rows.map((row) => [row.labels.join(' '), row.exists, row.stock, row.unlimited])).toEqual(
      [
        ["Women's S", true, '12', false],
        ["Women's L", false, '0', false],
        ["Men's S", false, '0', false],
        // An unlimited variant holds no number; its field stays empty.
        ["Men's L", true, '', true],
      ],
    )
    expect(rows[3]!.hidden).toBe(true)
  })

  it('are the one variant of an item without axes', () => {
    const mug = { ...shirt([variant('only', [], 40)]), axes: [] }

    expect(variantRows(mug)).toMatchObject([{ labels: [], exists: true, stock: '40' }])
  })
})

describe('what saving the variants asks for', () => {
  const rows = () => variantRows(shirt([variant('v1', ['w', 's'], 12)]))

  it('names the variants that exist, and the stock of each that changed', () => {
    const edited = rows().map((row) =>
      row.labels.join(' ') === "Women's S"
        ? { ...row, stock: '20' }
        : row.labels.join(' ') === "Men's L"
          ? { ...row, exists: true, stock: '', unlimited: true }
          : row,
    )

    expect(variantsPlan(edited)).toEqual({
      variants: [
        { valueIds: ['w', 's'], hidden: false },
        { valueIds: ['m', 'l'], hidden: false },
      ],
      stocks: [
        { valueIds: ['w', 's'], stock: 20 },
        { valueIds: ['m', 'l'], stock: null },
      ],
    })
  })

  it('leaves out a variant that no longer exists', () => {
    const edited = rows().map((row) => ({ ...row, exists: false }))

    expect(variantsPlan(edited)).toEqual({ variants: [], stocks: [] })
  })

  it.each([
    ['a stock that is no whole number', '2.5'],
    ['a stock below zero', '-1'],
    ['an empty stock of a variant that is not unlimited', ''],
  ])('refuses %s', (_, stock) => {
    const edited = rows().map((row) => (row.exists ? { ...row, stock } : row))

    expect(variantsPlan(edited)).toEqual({ problem: 'stock', row: edited[0] })
  })

  it('refuses more variants than an item holds', () => {
    const many = Array.from({ length: MAX_ITEM_VARIANTS + 1 }, (_, n) => ({
      ...rows()[0]!,
      exists: true,
      valueIds: [`v${n}`],
    }))

    expect(variantsPlan(many)).toEqual({ problem: 'limit' })
  })

  it('says which variants the form was filled with, each hidden or shown, and no stock', () => {
    const read = shirt([variant('v1', ['w', 's'], 12), variant('v2', ['m', 'l'], null, true)])

    expect(knownVariants(read)).toEqual([
      { id: 'v1', hidden: false },
      { id: 'v2', hidden: true },
    ])
    expect(knownVariants(shirt())).toEqual([])
  })
})

describe('the stock saving the variants writes', () => {
  const loaded = shirt([variant('v1', ['w', 's'], 12), variant('v2', ['w', 'l'], 50)])
  const stocks = (first: number | null, second: number | null) => [
    { valueIds: ['w', 's'], stock: first },
    { valueIds: ['w', 'l'], stock: second },
  ]

  it('is that of a variant whose number the form changed', () => {
    expect(stockWrites(loaded, loaded, stocks(20, 50))).toEqual([{ variantId: 'v1', stock: 20 }])
    expect(stockWrites(loaded, loaded, stocks(12, null))).toEqual([
      { variantId: 'v2', stock: null },
    ])
    expect(stockWrites(loaded, loaded, stocks(12, 50))).toEqual([])
  })

  it('leaves a number the form did not change as the API holds it by now', () => {
    // Someone else lowered the stock of the second variant since the form was filled.
    const saved = shirt([variant('v1', ['w', 's'], 12), variant('v2', ['w', 'l'], 20)])

    expect(stockWrites(loaded, saved, stocks(12, 50))).toEqual([])
    expect(stockWrites(loaded, saved, stocks(30, 50))).toEqual([{ variantId: 'v1', stock: 30 }])
  })

  it('sets the number of a variant the save made, and none that the API holds already', () => {
    const saved = shirt([
      variant('v1', ['w', 's'], 12),
      // Made anew: the one the form was filled from is gone.
      variant('v9', ['w', 'l'], 0),
      variant('v3', ['m', 'l'], 0),
    ])

    expect(
      stockWrites(loaded, saved, [...stocks(12, 50), { valueIds: ['m', 'l'], stock: 0 }]),
    ).toEqual([{ variantId: 'v9', stock: 50 }])
    expect(
      stockWrites(loaded, saved, [...stocks(12, 50), { valueIds: ['m', 'l'], stock: 7 }]),
    ).toEqual([
      { variantId: 'v9', stock: 50 },
      { variantId: 'v3', stock: 7 },
    ])
  })

  it('writes nothing for a variant the API did not answer', () => {
    expect(stockWrites(loaded, shirt(), stocks(20, 50))).toEqual([])
  })
})

describe('the axes of an item, as their editor holds them', () => {
  it('are read from the item and written back with the identifiers they had', () => {
    const fields = axesFields(shirt())

    expect(axesBody(fields)).toEqual({
      axes: [
        {
          id: 'cut',
          name: 'Cut',
          values: [
            { id: 'w', label: "Women's" },
            { id: 'm', label: "Men's" },
          ],
        },
        {
          id: 'size',
          name: 'Size',
          values: [
            { id: 's', label: 'S' },
            { id: 'l', label: 'L' },
          ],
        },
      ],
    })
  })

  it('give a new axis and a new value no identifier, and drop a value left empty', () => {
    const fields = [
      ...axesFields(shirt()),
      { name: ' Colour ', values: [{ label: 'Black' }, { label: ' ' }] },
    ]

    expect(axesBody(fields)).toMatchObject({
      axes: [{ id: 'cut' }, { id: 'size' }, { name: 'Colour', values: [{ label: 'Black' }] }],
    })
  })

  it.each([
    ['an axis without a name', [{ name: ' ', values: [{ label: 'M' }] }]],
    ['an axis without a value', [{ name: 'Size', values: [{ label: ' ' }] }]],
    [
      'two axes of one name',
      [
        { name: 'Size', values: [{ label: 'M' }] },
        { name: 'size', values: [{ label: 'L' }] },
      ],
    ],
    ['a value twice in an axis', [{ name: 'Size', values: [{ label: 'M' }, { label: 'm ' }] }]],
  ])('refuse %s', (_, fields) => {
    expect(axesBody(fields)).toBeNull()
  })

  it('take every variant away once an axis is added or removed, and some once a value is', () => {
    const item = shirt([variant('v1', ['w', 's'])])
    const fields = axesFields(item)

    expect(takenByAxes(item, fields)).toBeNull()
    expect(takenByAxes(item, [{ ...fields[0]!, name: 'Fit' }, fields[1]!])).toBeNull()
    expect(takenByAxes(item, [...fields, { name: 'Colour', values: [{ label: 'Black' }] }])).toBe(
      'variants',
    )
    expect(takenByAxes(item, [fields[0]!])).toBe('variants')
    expect(
      takenByAxes(item, [fields[0]!, { ...fields[1]!, values: [fields[1]!.values[1]!] }]),
    ).toBe('variants')
    // A value added touches no variant.
    expect(
      takenByAxes(item, [
        fields[0]!,
        { ...fields[1]!, values: [...fields[1]!.values, { label: 'XL' }] },
      ]),
    ).toBeNull()
    // An item with no variant has none to lose.
    expect(takenByAxes(shirt(), [fields[0]!])).toBeNull()
  })

  it('take the variants of a value whose label is cleared, as the request leaves it out', () => {
    const item = shirt([variant('v1', ['w', 's'])])
    const [cut, size] = axesFields(item)
    const cleared = [cut!, { ...size!, values: [{ id: 's', label: ' ' }, size!.values[1]!] }]

    expect(axesBody(cleared)).toMatchObject({ axes: [{}, { values: [{ id: 'l', label: 'L' }] }] })
    expect(takenByAxes(item, cleared)).toBe('variants')
    // A new row left empty is no value yet: nothing goes with it.
    expect(
      takenByAxes(item, [cut!, { ...size!, values: [...size!.values, { label: '' }] }]),
    ).toBeNull()
  })

  it('take the size chart of a value that goes, of an item with no variant too', () => {
    const chart = { fileId: 'chart-w', width: 400, height: 300 }
    const item: MerchandiseItem = {
      ...shirt(),
      axes: [
        {
          id: 'cut',
          name: 'Cut',
          values: [{ ...value('w', "Women's"), sizeChart: chart }, value('m', "Men's")],
        },
        shirt().axes[1]!,
      ],
    }
    const [cut, size] = axesFields(item)

    expect(takenByAxes(item, [cut!, size!])).toBeNull()
    // The value without a chart goes with nothing.
    expect(takenByAxes(item, [{ ...cut!, values: [cut!.values[0]!] }, size!])).toBeNull()
    expect(takenByAxes(item, [{ ...cut!, values: [cut!.values[1]!] }, size!])).toBe('size-charts')
    expect(
      takenByAxes(item, [{ ...cut!, values: [{ id: 'w', label: '' }, cut!.values[1]!] }, size!]),
    ).toBe('size-charts')
    // An axis that goes takes its values, and their size charts.
    expect(takenByAxes(item, [size!])).toBe('size-charts')
  })

  it('name what goes: the variants, the size charts, or both', () => {
    const chart = { fileId: 'chart-w', width: 400, height: 300 }
    const item: MerchandiseItem = {
      ...shirt([variant('v1', ['w', 's']), variant('v2', ['m', 'l'])]),
      axes: [
        {
          id: 'cut',
          name: 'Cut',
          values: [{ ...value('w', "Women's"), sizeChart: chart }, value('m', "Men's")],
        },
        shirt().axes[1]!,
      ],
    }
    const [cut, size] = axesFields(item)

    // The value that goes held a variant and a size chart.
    expect(takenByAxes(item, [{ ...cut!, values: [cut!.values[1]!] }, size!])).toBe('both')
    // The value that goes held a variant alone, and the size chart stays with its own.
    expect(takenByAxes(item, [{ ...cut!, values: [cut!.values[0]!] }, size!])).toBe('variants')
    expect(takenByAxes(item, [cut!, { ...size!, values: [size!.values[0]!] }])).toBe('variants')
    // An axis added takes every variant, and no size chart.
    expect(takenByAxes(item, [cut!, size!, { name: 'Colour', values: [{ label: 'Black' }] }])).toBe(
      'variants',
    )
    // The axis that goes takes every variant, and the size chart of its value.
    expect(takenByAxes(item, [size!])).toBe('both')
  })
})

describe('what fills an editor of an item anew', () => {
  const item = shirt([variant('v1', ['w', 's'], 12)])
  const charted: MerchandiseItem = {
    ...item,
    axes: [
      {
        ...item.axes[0]!,
        values: [
          { ...value('w', "Women's"), sizeChart: { fileId: 'chart-w', width: 400, height: 300 } },
          value('m', "Men's"),
        ],
      },
      item.axes[1]!,
    ],
  }
  const renamed: MerchandiseItem = {
    ...item,
    axes: [item.axes[0]!, { ...item.axes[1]!, values: [value('s', 'Small'), value('l', 'L')] }],
  }

  it('is not a size chart set or removed, which neither editor holds', () => {
    expect(axesKey(charted)).toBe(axesKey(item))
    expect(variantsKey(charted)).toBe(variantsKey(item))
  })

  it('is, for the axes, a name, a label or a value of theirs, and no variant', () => {
    expect(axesKey(renamed)).not.toBe(axesKey(item))
    expect(axesKey({ ...item, axes: [item.axes[0]!] })).not.toBe(axesKey(item))
    expect(axesKey(shirt([variant('v1', ['w', 's'], 30), variant('v2', ['m', 'l'])]))).toBe(
      axesKey(item),
    )
  })

  it('is, for the variants, which exist, their stock, whether they are hidden and their names', () => {
    expect(variantsKey(shirt([variant('v1', ['w', 's'], 30)]))).not.toBe(variantsKey(item))
    expect(variantsKey(shirt([variant('v1', ['w', 's'], 12, true)]))).not.toBe(variantsKey(item))
    expect(variantsKey(shirt())).not.toBe(variantsKey(item))
    expect(variantsKey(renamed)).not.toBe(variantsKey(item))
    expect(variantsKey(shirt([variant('v9', ['w', 's'], 12)]))).not.toBe(variantsKey(item))
  })

  it('is not the order the variants or their values come in', () => {
    const two = [variant('v1', ['w', 's'], 12), variant('v2', ['m', 'l'], 3)]

    expect(variantsKey(shirt([...two].reverse()))).toBe(variantsKey(shirt(two)))
    expect(variantsKey(shirt([variant('v1', ['s', 'w'], 12)]))).toBe(variantsKey(item))
  })

  it('stays small however many combinations the axes make', () => {
    const many = { ...shirt([variant('one', ['0-0', '1-0', '2-0'])]), axes: grid27000 }

    expect(variantsKey(many).length).toBeLessThan(5000)
  })

  it('is another item', () => {
    const mug = { ...shirt([variant('only', [], 40)]), axes: [] }

    expect(axesKey({ ...mug, id: 'cup' })).not.toBe(axesKey(mug))
    expect(variantsKey({ ...mug, id: 'cup' })).not.toBe(variantsKey(mug))
  })
})

describe('an image chosen for an item', () => {
  const file = (type: string, size = 1000) => ({ type, size }) as File

  it('is a JPEG, a PNG or a WebP within the limit', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(imageProblem(file(type))).toBeNull()
    }
    expect(imageProblem(file('image/png', MAX_MERCHANDISE_IMAGE_SIZE))).toBeNull()
  })

  it('is refused as another type, an SVG among them, or over the limit', () => {
    expect(imageProblem(file('image/svg+xml'))).toBe('type')
    expect(imageProblem(file('application/pdf'))).toBe('type')
    expect(imageProblem(file('image/png', MAX_MERCHANDISE_IMAGE_SIZE + 1))).toBe('size')
  })
  // A partner's logo is chosen the same way, under the 2 MB of a logo.
  it('is held to a smaller limit where the image is a logo', () => {
    const logoLimit = 2 * 1024 * 1024
    expect(imageProblem(file('image/png', logoLimit), logoLimit)).toBeNull()
    expect(imageProblem(file('image/png', logoLimit + 1), logoLimit)).toBe('size')
  })
})

describe('the form of a merchandise item', () => {
  const fields = (values: Partial<typeof EMPTY_ITEM> = {}) => ({
    ...EMPTY_ITEM,
    name: 'Mug',
    price: '35',
    perOrderLimit: '4',
    ...values,
  })

  it('reads the name, the price and the most a single order may take', () => {
    expect(
      itemBody(
        fields({ name: ' Mug ', description: ' Ceramic. ', picturesIllustrative: true }),
        parseMoney,
      ),
    ).toEqual({
      body: {
        name: 'Mug',
        description: 'Ceramic.',
        amountMinor: 3500,
        perOrderLimit: 4,
        picturesIllustrative: true,
      },
    })
  })

  it.each([
    ['no name', { name: '' }, ['name']],
    ['a price that is no amount', { price: 'cheap' }, ['price']],
    ['a limit an order below one', { perOrderLimit: '0' }, ['perOrderLimit']],
    ['a limit an order over 100', { perOrderLimit: '101' }, ['perOrderLimit']],
    ['a limit an order left empty', { perOrderLimit: ' ' }, ['perOrderLimit']],
  ])('names what is wrong with %s', (_, values, problems) => {
    expect(itemBody(fields(values), parseMoney)).toEqual({ problems })
  })

  it('fills the form from an item', () => {
    expect(itemFields(shirt(), (amount) => (amount / 100).toFixed(2))).toEqual({
      name: 'T-shirt',
      description: '',
      price: '80.00',
      perOrderLimit: '5',
      picturesIllustrative: false,
    })
  })
})
