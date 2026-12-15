import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { ids, orderSeller } from '../pages/offer.fixture'
import { SellerBand } from './seller-band'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (seller = orderSeller()) =>
  renderWithProviders(
    <SellerBand
      tenantSlug="convention-a"
      seller={seller}
      documents={[
        ...seller.documents,
        { kind: 'edition-rules', title: 'Edition rules', versionId: ids.size },
      ]}
    />,
  )

// docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R9, R10 and R11.
describe('the seller band', () => {
  it('names the seller, the address on one line, the number and the contact email address', () => {
    view()

    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByText('1 Main St, 00-001 Warszawa')).toBeDefined()
    expect(within(band).getByText('KRS 0000000000')).toBeDefined()
    const email = within(band).getByRole('link', { name: 'shop@seller.test' })
    expect(email.getAttribute('href')).toBe('mailto:shop@seller.test')
    // Tall enough for a finger on a phone.
    expect(email.className).toContain('min-h-11')
  })

  it('links the shop terms and the privacy policy, in a tab of their own, and no other document', () => {
    view()

    const band = screen.getByRole('complementary', { name: 'Seller' })
    const terms = within(band).getByRole('link', { name: 'Shop terms' })
    expect(terms.getAttribute('href')).toMatch(
      new RegExp(`/public/tenants/convention-a/document-versions/${ids.termsVersion}$`),
    )
    expect(terms.getAttribute('target')).toBe('_blank')
    expect(within(band).getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toMatch(
      new RegExp(`/document-versions/${ids.policyVersion}$`),
    )
    expect(within(band).queryByRole('link', { name: 'Edition rules' })).toBeNull()
  })

  it('shows the seller as the convention wrote it, never translated', () => {
    i18n.loadAndActivate({ locale: 'pl', messages: {} })
    try {
      view(orderSeller({ name: 'Stowarzyszenie „Trzeci Księżyc”' }))

      expect(screen.getByText('Stowarzyszenie „Trzeci Księżyc”')).toBeDefined()
    } finally {
      i18n.loadAndActivate({ locale: 'en', messages: {} })
    }
  })
})
