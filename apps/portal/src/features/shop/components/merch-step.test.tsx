import { i18n } from '@lingui/core'
import { type Offer } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Draft, emptyDraft } from '../model/checkout'
import { ids, offer } from '../pages/offer.fixture'
import { MerchStep } from './merch-step'

type Item = Offer['items'][number]

/** The merch step of the standard ticket type, whose items are the fixture's two. */
const view = (items: (item: Item) => Item = (item) => item, draft: Partial<Draft> = {}) =>
  renderWithProviders(
    <MerchStep
      offer={offer({ items: offer().items.map(items) })}
      draft={{ ...emptyDraft(ids.standard), ...draft }}
      tenantSlug="convention-a"
      ranOut={null}
      preorderDeadline={null}
      change={() => undefined}
    />,
  )

/** The step as the checkout holds it: what the buyer adds stays in the order. */
function Step({ items }: { items: Offer['items'] }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft(ids.standard))
  return (
    <MerchStep
      offer={offer({ items })}
      draft={draft}
      tenantSlug="convention-a"
      ranOut={null}
      preorderDeadline={null}
      change={(changes) => setDraft((held) => ({ ...held, ...changes }))}
    />
  )
}

const CUT = 'cut'
const [WOMEN, MEN, WOMEN_M, WOMEN_L, MEN_L] = ['women', 'men', 'women-m', 'women-l', 'men-l']

/**
 * The fixture's shirt in two cuts: the women's M has 5 left, the women's L none, and the men's L
 * 2; there is no men's M. One order takes at most 5 shirts.
 */
const shirt = (): Item => {
  const base = offer().items.find((item) => item.id === ids.shirt)!
  return {
    ...base,
    axes: [
      {
        id: CUT,
        name: 'Cut',
        values: [
          { id: WOMEN, label: 'Women', sizeChart: null },
          { id: MEN, label: 'Men', sizeChart: null },
        ],
      },
      ...base.axes,
    ],
    variants: [
      { id: WOMEN_M, valueIds: [WOMEN, ids.sizeM], maxQuantity: 5 },
      { id: WOMEN_L, valueIds: [WOMEN, ids.sizeL], maxQuantity: 0 },
      { id: MEN_L, valueIds: [MEN, ids.sizeL], maxQuantity: 2 },
    ],
  }
}

const walk = () => {
  const user = userEvent.setup()
  renderWithProviders(<Step items={[shirt()]} />)
  const card = within(screen.getByRole('heading', { name: 'T-shirt' }).closest('li')!)
  const pick = (group: string, value: string) =>
    user.click(
      within(card.getByRole('radiogroup', { name: group })).getByRole('radio', { name: value }),
    )
  const add = async (quantity: number) => {
    await user.selectOptions(
      card.getByRole('combobox', { name: 'Quantity of T-shirt' }),
      `${quantity}`,
    )
    await user.click(card.getByRole('button', { name: 'Add to the order' }))
  }
  const lines = () =>
    within(card.getByRole('list', { name: 'In your order: T-shirt' }))
      .getAllByRole('listitem')
      .map((line) => line.querySelector('span')!.textContent)
  return { user, card, pick, add, lines }
}

/** The card of an item, found by its name. */
const card = (name: string) => screen.getByRole('heading', { name }).closest('li')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('MerchStep', () => {
  // docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md
  it('shows the description of an item formatted, as the organizers wrote it', () => {
    view((item) =>
      item.id === ids.shirt ? { ...item, description: 'Cotton, **printed** here.' } : item,
    )

    expect(within(card('T-shirt')).getByText('printed').tagName).toBe('STRONG')
  })

  // docs/specs/0004-checkout-and-orders.md, C12.
  it('offers a choice on each axis, each value open only where a variant with it is left', async () => {
    const { card, pick } = walk()

    const cuts = within(card.getByRole('radiogroup', { name: 'Cut' }))
    const sizes = within(card.getByRole('radiogroup', { name: 'Size' }))
    expect(cuts.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Women', 'Men'])

    await pick('Cut', 'Women')
    expect(cuts.getByRole('radio', { name: 'Women' }).getAttribute('aria-checked')).toBe('true')
    // The women's L is out: its size is still there, and says so.
    expect(
      sizes.getByRole('radio', { name: 'L (unavailable)' }).hasAttribute('data-disabled'),
    ).toBe(true)
    expect(sizes.getByRole('radio', { name: 'M' }).hasAttribute('data-disabled')).toBe(false)

    await pick('Cut', 'Men')
    expect(sizes.getByRole('radio', { name: 'M (unavailable)' })).toBeDefined()
    expect(sizes.getByRole('radio', { name: 'L' }).hasAttribute('data-disabled')).toBe(false)
  })

  it('asks for a value on each axis left unchosen, and adds nothing', async () => {
    const { user, card, pick } = walk()

    await pick('Cut', 'Women')
    await user.click(card.getByRole('button', { name: 'Add to the order' }))

    const sizes = card.getByRole('radiogroup', { name: 'Size' })
    expect(within(sizes).getAllByRole('radio')[0]!.getAttribute('aria-invalid')).toBe('true')
    expect(card.getByText('Choose one.')).toBeDefined()
    expect(card.queryByRole('list', { name: 'In your order: T-shirt' })).toBeNull()
  })

  // docs/specs/0004-checkout-and-orders.md, C13.
  it('adds to the line of a variant chosen again, rather than replacing it', async () => {
    const { pick, add, lines } = walk()

    await pick('Cut', 'Women')
    await pick('Size', 'M')
    await add(3)
    expect(lines()).toEqual(['3 × T-shirt (Women, M)'])
    await add(2)

    expect(lines()).toEqual(['5 × T-shirt (Women, M)'])
  })

  it('offers no more of a variant than its stock and the limit an order leave beside the order', async () => {
    const { card, pick, add } = walk()
    const quantities = () =>
      within(card.getByRole('combobox', { name: 'Quantity of T-shirt' }))
        .getAllByRole('option')
        .map((option) => option.textContent)

    await pick('Cut', 'Women')
    await pick('Size', 'M')
    expect(quantities()).toEqual(['1', '2', '3', '4', '5'])
    await add(4)
    expect(quantities()).toEqual(['1'])
    // The men's L has 2 left, and the order takes one more shirt.
    await pick('Cut', 'Men')
    await pick('Size', 'L')
    expect(quantities()).toEqual(['1'])
  })

  it('tells the limit an order, and in place of the choice once the order holds it', async () => {
    const { card, pick, add, lines } = walk()

    expect(card.getByText('Up to 5 per order.')).toBeDefined()
    await pick('Cut', 'Women')
    await pick('Size', 'M')
    await add(5)

    expect(card.getByRole('status').textContent).toBe(
      'Your order holds as many of this item as one order takes. Remove one to choose another.',
    )
    // Nothing stands disabled without a word: the choice is gone until a line is removed.
    expect(card.queryByRole('radiogroup')).toBeNull()
    expect(card.queryByRole('combobox')).toBeNull()
    expect(card.queryByRole('button', { name: 'Add to the order' })).toBeNull()
    expect(lines()).toEqual(['5 × T-shirt (Women, M)'])

    await userEvent.click(card.getByRole('button', { name: 'Remove T-shirt (Women, M)' }))
    expect(card.getByRole('radiogroup', { name: 'Cut' })).toBeDefined()
  })

  it('tells a variant the order holds all of, while another can still be chosen', async () => {
    const { card, pick, add } = walk()

    await pick('Cut', 'Men')
    await pick('Size', 'L')
    await add(2)

    expect(card.getByText('Your order holds all of this variant there is to order.')).toBeDefined()
    expect(card.queryByRole('button', { name: 'Add to the order' })).toBeNull()
    await pick('Cut', 'Women')
    await pick('Size', 'M')
    expect(card.queryByText('Your order holds all of this variant there is to order.')).toBeNull()
    expect(card.getByRole('button', { name: 'Add to the order' })).toBeDefined()
  })

  it('reads out what was added', async () => {
    const { card, pick, add } = walk()

    await pick('Cut', 'Women')
    await pick('Size', 'M')
    await add(2)

    const said = card.getByText('Added to your order: 2 × T-shirt (Women, M)')
    expect(said.getAttribute('aria-live')).toBe('polite')
  })

  it('offers an item without axes with no choice to make', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Step items={offer().items} />)
    const pin = within(card('Enamel pin'))

    expect(pin.queryByRole('radiogroup')).toBeNull()
    await user.click(pin.getByRole('button', { name: 'Add to the order' }))
    expect(pin.getByRole('list', { name: 'In your order: Enamel pin' }).textContent).toContain(
      '1 × Enamel pin',
    )
  })
})
