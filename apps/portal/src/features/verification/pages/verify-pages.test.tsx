import { i18n } from '@lingui/core'
import { QueryClient } from '@tanstack/react-query'
import { ORPCError } from '@orpc/client'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { ids, offer, opened } from './opened.fixture'
import { VerifyCheckoutPage } from './verify-checkout-page'
import { VerifyEditionPage } from './verify-edition-page'
import { VerifyShopPage } from './verify-shop-page'

// docs/specs/0030-shop-verification-link.md: the holder of a verification link, with no sign-in,
// reads the edition's page, walks its shop to the Summary and orders nothing.

const api = vi.hoisted(() => ({ open: vi.fn(), picture: vi.fn(), place: vi.fn() }))

vi.mock('../api/verification', () => ({
  openVerification: api.open,
  verificationPicture: api.picture,
}))

// What places an order is the one thing a verification link must never reach.
vi.mock('../../shop/api/shop', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  placeOrder: api.place,
}))

// A made-up token with little entropy, so that no secret scanner mistakes it for a key.
const TOKEN = 'verify-token-'.repeat(3)

/** The address the pages carry: its token after the `#`. */
const hashed = (path: string) => `${path}#${TOKEN}`

const Where = () => {
  const { pathname, search, hash } = useLocation()
  return <p data-testid="where">{`${pathname}${search}${hash}`}</p>
}

const view = (url: string) =>
  renderWithProviders(
    <>
      <Routes>
        <Route path="/verify" element={<VerifyEditionPage />} />
        <Route path="/verify/shop" element={<VerifyShopPage />} />
        <Route path="/verify/checkout" element={<VerifyCheckoutPage />} />
      </Routes>
      <Where />
    </>,
    { url },
  )

/** The shop once its offer is drawn: its skeleton names the page too. */
const shopDrawn = () => screen.findByText('Every price is a gross amount.')
const hrefs = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'))
let user: ReturnType<typeof userEvent.setup>
const type = async (label: string | RegExp, value: string) => {
  const field = screen.getByLabelText(label)
  await user.clear(field)
  await user.type(field, value)
}
const press = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  user = userEvent.setup()
  window.sessionStorage.clear()
  useSession.setState({ status: 'ready', account: null })
  api.open.mockReset().mockResolvedValue(opened())
  api.picture.mockReset()
  api.place.mockReset()
})

afterEach(cleanup)

const NOTICE =
  'This page is shown for verification. The shop does not sell yet, and nothing can be ordered.'

describe('a link that does not open', () => {
  it.each([
    ['no token', '/verify'],
    ['a text that is no token', '/verify#short'],
  ])('says only that it does not work, for %s, and asks the API nothing', async (_name, url) => {
    view(url)

    expect(await screen.findByText('This link does not work.')).toBeDefined()
    expect(api.open).not.toHaveBeenCalled()
    expect(screen.queryByText('Convention A 2027')).toBeNull()
  })

  it.each(['/verify', '/verify/shop', '/verify/checkout?ticketType=x'])(
    'says only that it does not work on %s once the API finds it not there',
    async (path) => {
      api.open.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
      view(hashed(path))

      expect(await screen.findByText('This link does not work.')).toBeDefined()
      expect(screen.queryByText('Convention A 2027')).toBeNull()
      expect(screen.queryByText('Convention A')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(api.open).toHaveBeenCalledTimes(1)
    },
  )
})

describe('the edition page under a link', () => {
  it('opens the link once with its token, and shows the edition with the notice', async () => {
    view(hashed('/verify'))

    expect(
      await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 }),
    ).toBeDefined()
    expect(api.open).toHaveBeenCalledTimes(1)
    expect(api.open).toHaveBeenCalledWith(TOKEN)
    expect(screen.getByRole('status').textContent).toBe(NOTICE)
    expect(screen.getByRole('region', { name: 'Tickets' })).toBeDefined()
    expect(screen.getByText('Frequently asked questions')).toBeDefined()
  })

  it('names the edition in the tab of no page', async () => {
    view(hashed('/verify'))
    await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

    expect(document.title).toMatch(/^Shop verification/)
    expect(document.title).not.toMatch(/Convention A/)
  })

  it('keeps the token in the address of the shop it leads to, and leads nowhere else', async () => {
    view(hashed('/verify'))
    await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

    expect(screen.getByRole('link', { name: 'Buy a ticket' }).getAttribute('href')).toBe(
      hashed('/verify/shop'),
    )
    expect(screen.getByRole('link', { name: 'Choose Standard' }).getAttribute('href')).toBe(
      hashed(`/verify/checkout?ticketType=${ids.standard}`),
    )
    // Neither the convention's page, nor another edition, nor a ticket of the account.
    for (const href of hrefs()) {
      expect(href).not.toBe('/convention-a')
      expect(href).not.toMatch(/^\/convention-a\//)
      expect(href).not.toBe('/account/orders')
    }
    expect(screen.queryByRole('link', { name: 'My ticket' })).toBeNull()
    expect(screen.queryByText('Other editions')).toBeNull()
  })

  it('moves to a part without taking the token out of the address', async () => {
    const scroll = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scroll
    view(hashed('/verify'))
    await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

    const parts = within(screen.getByRole('navigation', { name: 'On this page' }))
    await user.click(parts.getByRole('button', { name: 'Questions' }))

    expect(scroll).toHaveBeenCalled()
    expect(screen.getByTestId('where').textContent).toBe(hashed('/verify'))
  })

  it('names the convention with no link to its page', async () => {
    view(hashed('/verify'))
    await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

    expect(screen.getByText('Convention A')).toBeDefined()
    expect(screen.queryByRole('link', { name: 'Convention A' })).toBeNull()
  })
})

describe('the shop under a link', () => {
  it('says so in a notice of its own, and names the seller and the documents', async () => {
    view(hashed('/verify/shop'))

    expect(await shopDrawn()).toBeDefined()
    expect(screen.getByRole('status').textContent).toBe(NOTICE)
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Shop terms' }).getAttribute('href')).toMatch(
      /\/public\/tenants\/convention-a\/document-versions\//,
    )
    expect(within(band).getByRole('link', { name: 'Privacy policy' })).toBeDefined()
  })

  it('names the provider the offer names, and offers no moment to choose', async () => {
    view(hashed('/verify/shop'))
    await shopDrawn()

    expect(screen.getByText('Payments are handled by Przelewy24.')).toBeDefined()
    expect(screen.queryByText(/The offer is shown as it stands/)).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('names no provider when the offer names none, and no seller band without a seller', async () => {
    api.open.mockResolvedValue(opened({ offer: offer({ provider: null, seller: null }) }))
    view(hashed('/verify/shop'))
    await shopDrawn()

    expect(screen.queryByText(/Payments are handled by/)).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Seller' })).toBeNull()
    expect(screen.queryByText(/seller’s details are incomplete/)).toBeNull()
  })

  it('keeps the token in the address of the checkout and of the edition it leads to', async () => {
    view(hashed('/verify/shop'))
    await shopDrawn()

    expect(screen.getByRole('link', { name: 'Choose Standard' }).getAttribute('href')).toBe(
      hashed(`/verify/checkout?ticketType=${ids.standard}`),
    )
    expect(screen.getByRole('link', { name: 'Back to the edition' }).getAttribute('href')).toBe(
      hashed('/verify'),
    )
    expect(
      screen.getByRole('link', { name: 'Frequently asked questions' }).getAttribute('href'),
    ).toBe(hashed('/verify'))
  })

  it('opens the link once for the whole way from the edition to the shop', async () => {
    view(hashed('/verify'))
    await screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

    await user.click(screen.getByRole('link', { name: 'Buy a ticket' }))

    expect(await shopDrawn()).toBeDefined()
    expect(screen.getByTestId('where').textContent).toBe(hashed('/verify/shop'))
    expect(api.open).toHaveBeenCalledTimes(1)
  })
})

describe('the checkout under a link', () => {
  const checkout = hashed(`/verify/checkout?ticketType=${ids.standard}`)
  const stepHeading = (name: string) => screen.findByRole('heading', { name, level: 2 })

  /** Walks the steps of a visitor with no account to the Summary. */
  async function toSummary() {
    await stepHeading('Ticket holder')
    await type(/name or nickname/, 'Ada')
    await type('Email address', 'ada@example.test')
    await type('Repeat the email address', 'ada@example.test')
    await type('City you travel from', 'Poznań')
    await press('Next')
    await stepHeading('Summary')
  }

  it('starts at the first step with no offer to sign in, and says it is a verification', async () => {
    view(checkout)

    await stepHeading('Ticket holder')
    expect(screen.queryByRole('button', { name: 'Continue without an account' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Sign in|Create an account/ })).toBeNull()
    expect(screen.getAllByRole('status')[0]!.textContent).toBe(NOTICE)
    expect(screen.getByRole('link', { name: 'Back to the shop' }).getAttribute('href')).toBe(
      hashed('/verify/shop'),
    )
  })

  it('walks to the Summary with the total and the seller, and has nothing to order', async () => {
    view(checkout)
    await toSummary()

    expect(screen.getByText(/^Total: /).textContent).toMatch(/120[.,]00/)
    expect(screen.getByText('The shop does not sell yet. Nothing can be ordered.')).toBeDefined()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    expect(screen.queryByLabelText(/discount code/i)).toBeNull()
    expect(screen.queryByRole('link', { name: /Sign in|Create an account/ })).toBeNull()
    expect(
      within(screen.getByRole('region', { name: 'Seller' })).getByText('Seller Ltd'),
    ).toBeDefined()
    expect(screen.getByRole('complementary', { name: 'Seller' })).toBeDefined()
    // The provider's consent is asked where an open shop asks it.
    expect(
      screen.getByRole('checkbox', { name: /I accept the terms of the provider/ }),
    ).toBeDefined()
  })

  it('places nothing, and asks the API for no price of a code', async () => {
    view(checkout)
    await toSummary()

    // What the Summary asks of a buyer is accepted, so that the submit reaches the guard of a
    // preview and not the check of the consents before it.
    await user.click(screen.getByRole('checkbox', { name: /I accept the shop terms/ }))
    await user.click(screen.getByRole('checkbox', { name: /I accept the terms of the provider/ }))
    // The Summary of a shop that sells nothing has no button that submits: the form's own
    // submit is what must place nothing.
    fireEvent.submit(document.querySelector('form')!)

    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(checkout))
    expect(api.place).not.toHaveBeenCalled()
    expect(screen.queryByRole('status', { name: /placed/ })).toBeNull()
  })

  it('goes on with no account for a free order too', async () => {
    api.open.mockResolvedValue(
      opened({
        offer: offer({
          ticketTypes: [{ ...offer().ticketTypes[0]!, priceMinor: 0 }],
        }),
      }),
    )
    view(checkout)
    await toSummary()

    expect(screen.queryByText('A free order needs an account')).toBeNull()
    expect(screen.queryByRole('link', { name: /Sign in/ })).toBeNull()
    expect(screen.getByText('The shop does not sell yet. Nothing can be ordered.')).toBeDefined()
  })

  it("keeps what it holds in the tab apart from a buyer's and an org's preview", async () => {
    view(checkout)
    await stepHeading('Ticket holder')
    await type(/name or nickname/, 'Ada')
    await press('Next')
    await waitFor(() => {
      const kept = Object.keys(window.sessionStorage)
      expect(kept).toEqual(['opos-checkout:convention-a:2027:verify'])
    })
    // The token is in no key and in no value.
    for (const key of Object.keys(window.sessionStorage)) {
      expect(key).not.toContain(TOKEN)
      expect(window.sessionStorage.getItem(key)).not.toContain(TOKEN)
    }
  })

  // Two links may be held in the tab: the checkout of one edition never carries over what a buyer
  // typed into another's, though the ticket type asked for is the same.
  it('begins the checkout anew for another edition, under another link', async () => {
    const OTHER = 'other-token-'.repeat(3)
    // Both links were opened in the tab already: moving between them shows no wait between.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(
      ['shop-verification', OTHER],
      opened({
        edition: {
          ...opened().edition,
          id: '00000000-0000-4000-8000-000000000099',
          slug: '2028',
        },
      }),
    )
    const Go = () => {
      const navigate = useNavigate()
      return (
        <button
          onClick={() => void navigate(`/verify/checkout?ticketType=${ids.standard}#${OTHER}`)}
        >
          Open the other link
        </button>
      )
    }
    renderWithProviders(
      <>
        <Routes>
          <Route path="/verify/checkout" element={<VerifyCheckoutPage />} />
        </Routes>
        <Go />
      </>,
      { url: checkout, client },
    )
    await stepHeading('Ticket holder')
    await type(/name or nickname/, 'Ada')
    await press('Next')

    await user.click(screen.getByRole('button', { name: 'Open the other link' }))

    expect(api.open).not.toHaveBeenCalledWith(OTHER)
    await stepHeading('Ticket holder')
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe(''),
    )
  })

  it('sends a ticket type the offer does not hold back to the shop, with the token', async () => {
    view(hashed('/verify/checkout?ticketType=unknown'))

    await shopDrawn()
    expect(screen.getByTestId('where').textContent).toBe(hashed('/verify/shop'))
  })
})
