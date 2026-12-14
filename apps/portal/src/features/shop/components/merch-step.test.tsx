import { i18n } from '@lingui/core'
import { type Offer } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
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
})
