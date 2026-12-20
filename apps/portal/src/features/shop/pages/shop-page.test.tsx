import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import type * as preview from '../../preview'
import { ids, offer } from './offer.fixture'
import { ShopPage } from './shop-page'

const api = vi.hoisted(() => ({
  offer: vi.fn(),
  questions: vi.fn(),
  previewOffer: vi.fn(),
  /** The edition as its orgs see it before it is public, once it is known. */
  seen: { settled: true, edition: undefined as object | undefined },
  previewParts: {},
}))

vi.mock('../api/shop', () => ({
  conventionOptions: () => ({
    queryKey: ['convention'],
    queryFn: () => ({ name: 'Convention A', timezone: 'Europe/Warsaw', logo: null }),
  }),
  offerOptions: () => ({ queryKey: ['offer'], queryFn: api.offer }),
  questionsOptions: () => ({ queryKey: ['questions'], queryFn: api.questions }),
}))
// Who sees what before the edition is public has tests of its own; the notice is shown as it is.
vi.mock('../../preview', async (original) => {
  const actual = await original<typeof preview>()
  return {
    ...actual,
    usePreviewEdition: () => api.seen,
    usePreviewParts: (_slug: string, _edition: unknown, enabled: boolean) =>
      enabled ? api.previewParts : {},
    // The key is the real one, which the offer kept between two moments rests on.
    previewOfferOptions: (slug: string, editionId: string, at?: string) => ({
      queryKey: actual.previewOfferOptions(slug, editionId, at).queryKey,
      queryFn: () => api.previewOffer(at) as unknown,
    }),
  }
})

/** The moments the preview names: now, then two coming ones. */
const moments = ['2026-12-10T12:00:00.000Z', '2027-01-01T00:00:00.000Z', '2027-03-01T00:00:00.000Z']

/** The offer as its orgs see it before the shop opens, made at `at`. */
const previewed = (changes: Parameters<typeof offer>[0] = {}, at = moments[1]!) => ({
  ...offer(changes),
  at,
  moments,
})

/** An edition the account sees before it is public, with the parts it reads. */
const seenEdition = (isPublished: boolean, shop = true) => ({
  id: 'e-2027',
  slug: '2027',
  isPublished,
  reads: { page: true, shop },
})

const view = (search = '') =>
  renderWithProviders(<ShopPage />, {
    url: `/convention-a/2027/shop${search}`,
    path: '/:tenantSlug/:editionSlug/shop',
  })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.offer.mockReset().mockResolvedValue(offer())
  api.questions
    .mockReset()
    .mockResolvedValue([
      { id: '5a1c2b3d-0000-4000-8000-000000000001', question: 'How?', answer: 'So.' },
    ])
  api.previewOffer.mockReset()
  api.seen = { settled: true, edition: undefined }
  api.previewParts = {}
})

afterEach(cleanup)

describe('ShopPage', () => {
  it('shows each ticket type with its price in force and its short description', async () => {
    view()

    const standard = (await screen.findByRole('heading', { name: 'Standard' })).closest('li')!
    expect(document.title).toBe('Shop · OPOS')
    expect(within(standard).getByText('All three days.')).toBeDefined()
    // Its notice waits for the checkout (docs/specs/0033-ticket-type-notice.md, N6).
    expect(screen.queryByRole('note')).toBeNull()
    expect(document.body.textContent).not.toContain('Wait with buying it')
    // A gross amount with its currency.
    expect(within(standard).getByText(/120[.,]00/).textContent).toMatch(/PLN|zł/)
    expect(
      within(standard).getByRole('link', { name: 'Choose Standard' }).getAttribute('href'),
    ).toBe(`/convention-a/2027/shop/checkout?ticketType=${ids.standard}`)
    expect(screen.getByText('Every price is a gross amount.')).toBeDefined()
  })

  it.each([
    ['sold-out', 'Sold out'],
    ['not-yet', 'Not yet on sale'],
    ['closed', 'Sales closed'],
  ] as const)('shows a ticket type that is %s as "%s", and not selectable', async (state, text) => {
    const shown = offer()
    shown.ticketTypes[1]!.state = state
    api.offer.mockResolvedValue(shown)
    view()

    const supporter = (await screen.findByRole('heading', { name: 'Supporter' })).closest('li')!
    expect(within(supporter).getByText(text)).toBeDefined()
    expect(within(supporter).queryByRole('link')).toBeNull()
  })

  // docs/specs/0026-age-band-messages-and-blocks.md, A6: as on the edition's page.
  it('shows the message of each blocked band, with its years, above the ticket types', async () => {
    const base = offer()
    api.offer.mockResolvedValue({
      ...base,
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
      ageBandSettings: {
        ...base.ageBandSettings,
        child: { blocked: true, message: 'Children enter free.' },
        // A message alone blocks nothing: checkout shows it, not the shop.
        teen: { blocked: false, message: 'Bring the form.' },
      },
    })
    view()

    const heading = await screen.findByRole('heading', { name: 'Standard' })
    const notices = screen.getAllByRole('status')
    expect(notices.map((notice) => notice.textContent)).toEqual([
      'Child, under 13Children enter free.',
    ])
    expect(screen.queryByText('Bring the form.')).toBeNull()
    expect(
      notices[0]!.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('offers an order of merchandise alone while such orders are on', async () => {
    view()

    expect(
      (await screen.findByRole('link', { name: 'Order merchandise' })).getAttribute('href'),
    ).toBe('/convention-a/2027/shop/checkout?ticketType=none')

    cleanup()
    api.offer.mockResolvedValue(offer({ merchOnly: false }))
    view()
    await screen.findByRole('heading', { name: 'Standard' })
    expect(screen.queryByRole('link', { name: 'Order merchandise' })).toBeNull()
  })

  it.each([
    ['a closed shop', { open: false, onSale: false }],
    ['a shop with nothing on sale', { onSale: false }],
  ])('shows the org’s message instead of products for %s', async (_, changes) => {
    api.offer.mockResolvedValue(offer(changes))
    view()

    expect(await screen.findByText('See you next year.')).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Standard' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Choose/ })).toBeNull()
  })

  it('says sales are closed when the org wrote no message of its own', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, salesClosedMessage: null }))
    view()

    expect(await screen.findByText('Sales are closed for now.')).toBeDefined()
  })

  it('names the payment methods, the seller, the documents, the FAQ and the provider’s terms', async () => {
    view()

    expect(
      await screen.findByText('Payment methods: BLIK, bank transfer, payment card'),
    ).toBeDefined()
    expect(screen.getByText('Seller Ltd')).toBeDefined()
    expect(screen.getByText('KRS 0000000000')).toBeDefined()
    expect(screen.getByRole('link', { name: 'shop@seller.test' }).getAttribute('href')).toBe(
      'mailto:shop@seller.test',
    )
    const about = screen.getByRole('region', { name: 'Payment and documents' })
    expect(within(about).getByRole('link', { name: 'Shop terms' }).getAttribute('href')).toMatch(
      new RegExp(`/public/tenants/convention-a/document-versions/${ids.termsVersion}$`),
    )
    // docs/specs/0019-edition-faq.md, D4: the questions on the edition's page, in this tab.
    const faq = await screen.findByRole('link', { name: 'Frequently asked questions' })
    expect(faq.getAttribute('href')).toBe('/convention-a/2027#questions')
    expect(faq.getAttribute('target')).toBeNull()
    expect(screen.getByRole('link', { name: 'Provider terms' }).getAttribute('href')).toBe(
      'https://provider.test/terms',
    )
  })

  // docs/specs/0019-edition-faq.md, D4.
  it('says nothing of questions while the edition shows none', async () => {
    api.questions.mockResolvedValue([])
    view()

    await screen.findByRole('region', { name: 'Payment and documents' })
    expect(screen.queryByRole('link', { name: 'Frequently asked questions' })).toBeNull()
  })

  it('sets the payment and the documents apart, each under its heading', async () => {
    view()

    const about = await screen.findByRole('region', { name: 'Payment and documents' })
    const under = (name: string) => within(about).getByRole('heading', { name }).parentElement!
    expect(within(under('Payment')).getByRole('link', { name: 'Provider terms' })).toBeDefined()
    expect(within(under('Documents')).getByRole('link', { name: 'Shop terms' })).toBeDefined()
    expect(
      within(under('Documents')).getByRole('link', { name: 'Frequently asked questions' }),
    ).toBeDefined()
    // What the shop sells is not part of it, nor the seller, whom the band names.
    expect(within(about).queryByRole('heading', { name: 'Standard' })).toBeNull()
    expect(within(about).queryByText('Seller Ltd')).toBeNull()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R4 and R11.
  it('ends with the seller band: the seller, the shop terms and the privacy policy', async () => {
    api.offer.mockResolvedValue(
      offer({
        documents: [
          { kind: 'shop-terms', title: 'Shop terms', versionId: ids.termsVersion },
          { kind: 'privacy-policy', title: 'Privacy policy', versionId: ids.policyVersion },
          { kind: 'edition-rules', title: 'Edition rules', versionId: ids.size },
        ],
      }),
    )
    view()

    const band = await screen.findByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByText('KRS 0000000000')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toMatch(
      new RegExp(`/document-versions/${ids.policyVersion}$`),
    )
    expect(within(band).getByRole('link', { name: 'Shop terms' })).toBeDefined()
    expect(within(band).queryByRole('link', { name: 'Edition rules' })).toBeNull()
  })

  // The footer names the convention's payment provider; it shows no logo.
  it.each([
    ['przelewy24', 'Przelewy24'],
    ['stripe', 'Stripe'],
  ] as const)('names the payment provider %s', async (name, brand) => {
    const shown = offer()
    shown.provider!.name = name
    api.offer.mockResolvedValue(shown)
    view()

    expect(await screen.findByText(`Payments are handled by ${brand}.`)).toBeDefined()
    expect(document.querySelector('footer img')).toBeNull()
  })

  // The fake provider has a sentence of its own: no name is put into another sentence.
  it('says that the fake provider takes no money', async () => {
    const shown = offer()
    shown.provider!.name = 'fake'
    api.offer.mockResolvedValue(shown)
    view()

    expect(
      await screen.findByText('Payments are handled by a fake provider that takes no money.'),
    ).toBeDefined()
  })

  // The shop never shows how much stock or capacity is left.
  it('shows no count of what is left', async () => {
    view()

    await screen.findByRole('heading', { name: 'Standard' })
    expect(document.body.textContent).not.toMatch(/\bleft\b|\bremaining\b/i)
  })

  it('is an unknown address for an edition that is not published', async () => {
    api.offer.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    view()

    expect(await screen.findByText(/not found|does not exist|Nothing here/i)).toBeDefined()
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1, S3 and P2.
  it('shows its orgs the offer of a shop not open yet, saying so, and leads them into the checkout', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue(previewed({ open: false, seller: null, provider: null }))
    api.seen = { settled: true, edition: seenEdition(true) }
    view()

    const standard = (await screen.findByRole('heading', { name: 'Standard' })).closest('li')!
    expect(
      within(standard).getByRole('link', { name: 'Choose Standard' }).getAttribute('href'),
    ).toBe(
      `/convention-a/2027/shop/checkout?ticketType=${ids.standard}&at=2027-01-01T00%3A00%3A00.000Z`,
    )
    expect(screen.getByRole('status').textContent).toBe(
      'The shop is not open yet. Only the organizers see its offer, and nothing can be ordered.',
    )
    expect(screen.queryByText('Sales are closed for now.')).toBeNull()
    // docs/specs/0029-seller-details-on-the-shops-pages.md, R5: where buyers will see the seller,
    // the orgs are told its details are incomplete.
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText(/^The seller’s details are incomplete\./)).toBeDefined()
  })

  it('shows its orgs the shop of an edition not published yet, with its questions', async () => {
    api.offer.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.questions.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.previewOffer.mockResolvedValue(previewed())
    api.previewParts = {
      questions: [{ id: '5a1c2b3d-0000-4000-8000-000000000009', question: 'Why?', answer: 'So.' }],
    }
    api.seen = { settled: true, edition: seenEdition(false) }
    view()

    expect(await screen.findByRole('heading', { name: 'Standard' })).toBeDefined()
    expect(screen.getByRole('status').textContent).toBe(
      'This edition is not published. Only its organizers see this page.',
    )
    expect(screen.getByRole('link', { name: /questions/i })).toBeDefined()
    // docs/specs/0029-seller-details-on-the-shops-pages.md, R5: the orgs see the seller as the
    // shop's buyers will.
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).queryByText(/incomplete/)).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O1 and S4.
  it('sells its orgs a shop in test mode, saying each order is a test order', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue({
      ...offer({ testing: true, seller: null }),
      at: moments[0],
      moments: [],
    })
    api.seen = { settled: true, edition: seenEdition(true) }
    view()

    const standard = (await screen.findByRole('heading', { name: 'Standard' })).closest('li')!
    expect(
      within(standard).getByRole('link', { name: 'Choose Standard' }).getAttribute('href'),
    ).toBe(`/convention-a/2027/shop/checkout?ticketType=${ids.standard}`)
    expect(screen.queryByRole('combobox', { name: /show the offer/i })).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(
      /^The shop is in test mode\. Only the organizers order in it, and each order is a test order/,
    )
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('lets its orgs choose among the moments the offer changes at, now first', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockImplementation((at?: string) =>
      Promise.resolve(previewed({ open: false }, at ?? moments[1])),
    )
    api.seen = { settled: true, edition: seenEdition(true) }
    view()

    const moment = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Show the offer as it stands on',
    })
    const options = within(moment).getAllByRole<HTMLOptionElement>('option')
    expect(options.map((option) => option.value)).toEqual(moments)
    expect(options[0]!.textContent).toBe('Now')
    expect(options[1]!.textContent).toMatch(/2027/)
    expect(moment.value).toBe(moments[1])
    expect(api.previewOffer).toHaveBeenCalledWith(undefined)

    await userEvent.setup().selectOptions(moment, moments[2]!)

    await waitFor(() => expect(api.previewOffer).toHaveBeenCalledWith(moments[2]))
    expect(
      (await screen.findByRole('link', { name: 'Choose Standard' })).getAttribute('href'),
    ).toBe(
      `/convention-a/2027/shop/checkout?ticketType=${ids.standard}&at=2027-03-01T00%3A00%3A00.000Z`,
    )
  })

  it('shows its orgs the moment its address names', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue(previewed({ open: false }, moments[2]))
    api.seen = { settled: true, edition: seenEdition(true) }
    view('?at=2027-03-01T00%3A00%3A00.000Z')

    const moment = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Show the offer as it stands on',
    })
    expect(moment.value).toBe(moments[2])
    expect(api.previewOffer).toHaveBeenCalledWith(moments[2])
  })

  it('shows the now its address kept from a while ago as now, as the API answers it', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue(previewed({ open: false }, moments[0]))
    api.seen = { settled: true, edition: seenEdition(true) }
    view('?at=2026-12-10T11%3A59%3A00.000Z')

    const moment = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Show the offer as it stands on',
    })
    const options = within(moment).getAllByRole<HTMLOptionElement>('option')
    expect(options.map((option) => option.value)).toEqual(moments)
    expect(moment.value).toBe(moments[0])
    expect(options.find((option) => option.selected)?.textContent).toBe('Now')
  })

  it('lets its orgs go back to now from a moment to come at which the offer no longer changes', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: '2027-05-01T00:00:00.000Z',
      moments: [moments[0]],
    })
    api.seen = { settled: true, edition: seenEdition(true) }
    view('?at=2027-05-01T00%3A00%3A00.000Z')

    const moment = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Show the offer as it stands on',
    })
    const options = within(moment).getAllByRole<HTMLOptionElement>('option')
    expect(options.map((option) => option.value)).toEqual([moments[0], '2027-05-01T00:00:00.000Z'])
    expect(options[0]!.textContent).toBe('Now')
    expect(moment.value).toBe('2027-05-01T00:00:00.000Z')
  })

  it('offers no moment to choose while the offer stands from now on as it does now', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: moments[0],
      moments: [moments[0]],
    })
    api.seen = { settled: true, edition: seenEdition(true) }
    view()

    await screen.findByRole('heading', { name: 'Standard' })
    expect(screen.queryByRole('combobox', { name: 'Show the offer as it stands on' })).toBeNull()
  })

  it('keeps the offer and the moment chosen shown while the offer at it is read', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockImplementation((at?: string) =>
      at === moments[1]
        ? new Promise(() => {})
        : Promise.resolve(previewed({ open: false }, at ?? moments[2])),
    )
    api.seen = { settled: true, edition: seenEdition(true) }
    view('?at=2027-03-01T00%3A00%3A00.000Z')
    const moment = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Show the offer as it stands on',
    })

    await userEvent.setup().selectOptions(moment, moments[1]!)

    await waitFor(() => expect(api.previewOffer).toHaveBeenCalledWith(moments[1]))
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: 'Show the offer as it stands on' })
        .value,
    ).toBe(moments[1])
    expect(screen.getByRole('heading', { name: 'Standard' })).toBeDefined()
  })

  it('shows an org without tickets read access what a visitor sees', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, salesClosedMessage: null }))
    api.seen = { settled: true, edition: seenEdition(true, false) }
    view()

    expect(await screen.findByText('Sales are closed for now.')).toBeDefined()
    expect(screen.queryByRole('status')).toBeNull()
    expect(api.previewOffer).not.toHaveBeenCalled()
  })
})
