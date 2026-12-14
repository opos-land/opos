import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { QueryClient } from '@tanstack/react-query'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { partTabsClass } from '../components/edition-page-skeleton'
import { EditionPage } from './edition-page'

const api = vi.hoisted(() => ({
  convention: vi.fn(),
  edition: vi.fn(),
  editions: vi.fn(),
  partners: vi.fn(),
  questions: vi.fn(),
  gettingThere: vi.fn(),
  shopOpen: true,
  /** Whether the offer is still being read. */
  offerPending: false,
  offer: undefined as object | undefined,
  /** Whether the offer is what only the edition's orgs see. */
  shopPreview: false,
  /** The edition as its orgs see it before it is published, once it is known. */
  seen: { settled: true, edition: undefined as object | undefined },
  /** The parts of the page an org reads of an unpublished edition. */
  previewParts: {},
  prefetchEdition: vi.fn(),
  /** The page of the signed-in account's ticket in the edition, when it bought one there. */
  myTicket: undefined as string | undefined,
  myTicketAsked: vi.fn(),
}))

vi.mock('../api/prefetch', () => ({
  prefetchEdition: api.prefetchEdition,
}))

vi.mock('../api/conventions', () => ({
  conventionOptions: () => ({ queryKey: ['convention'], queryFn: api.convention }),
  editionOptions: () => ({ queryKey: ['edition'], queryFn: api.edition }),
  editionsOptions: () => ({ queryKey: ['editions'], queryFn: api.editions }),
  partnersOptions: () => ({ queryKey: ['partners'], queryFn: api.partners }),
  questionsOptions: () => ({ queryKey: ['questions'], queryFn: api.questions }),
  gettingThereOptions: () => ({ queryKey: ['gettingThere'], queryFn: api.gettingThere }),
}))
// The shop's offer is the shop's to read, and its tickets its to show, with tests of their own.
vi.mock('../../shop', () => ({
  useShownOffer: () =>
    api.offerPending
      ? { status: 'pending' }
      : api.offer === undefined
        ? { status: 'not-found' }
        : {
            status: 'ready',
            offer: { ...api.offer, open: api.shopOpen },
            preview: api.shopPreview,
          },
  EditionTickets: ({ id }: { id: string }) => <section id={id} aria-label="Tickets of the shop" />,
  useMyTicketPath: (slug: string, editionId: string | undefined) => {
    api.myTicketAsked(slug, editionId)
    return api.myTicket
  },
  documentVersionUrl: (_api: string, slug: string, version: string) => `/files/${slug}/${version}`,
}))
// What its orgs see before the edition is public has tests of its own: here it is what they say.
vi.mock('../../preview', () => ({
  usePreviewEdition: () => api.seen,
  usePreviewParts: (_slug: string, _edition: unknown, enabled: boolean) =>
    enabled ? api.previewParts : {},
  PreviewNotice: ({ unpublished, shopClosed }: { unpublished: boolean; shopClosed: boolean }) =>
    unpublished || shopClosed ? (
      <p role="status">
        {[unpublished && 'Not published.', shopClosed && 'Shop not open.']
          .filter(Boolean)
          .join(' ')}
      </p>
    ) : null,
  PictureSource: ({ children }: { children: ReactNode }) => children,
  usePictureUrls: (_kind: string, files: unknown[], publicUrl: (file: unknown) => string) =>
    files.map(publicUrl),
}))
// MapLibre draws with WebGL on a real screen: here the map names its marks, each one a button
// that chooses it, and the one chosen.
vi.mock('../components/place-map', () => ({
  PlaceMap: ({
    marks,
    chosen,
    onChoose,
  }: {
    marks: { key: string; label: string; point: { latitude: number; longitude: number } }[]
    chosen: string | null
    onChoose: (key: string | null) => void
  }) => (
    <div data-testid="place-map" data-chosen={chosen ?? ''}>
      {marks.map((mark) => (
        <button
          key={mark.key}
          type="button"
          data-at={`${mark.point.latitude},${mark.point.longitude}`}
          onClick={() => onChoose(mark.key)}
        >
          {`Mark: ${mark.label}`}
        </button>
      ))}
    </div>
  ),
}))

const notFound = () => new ORPCError('request.not-found', { status: 404 })

const logo = { fileId: '0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60', width: 400, height: 200 }

const edition = (values: object = {}) => ({
  id: 'e-2027',
  slug: '2027',
  name: 'Convention A 2027',
  startsAt: '2027-06-01T08:00:00.000Z',
  endsAt: '2027-06-03T18:00:00.000Z',
  isActive: true,
  venueName: 'Congress Hall',
  venueAddress: '1 Main St',
  venueCity: 'Poznań',
  venueLatitude: 52.4064,
  venueLongitude: 16.9252,
  venueNote: null,
  ...values,
})

const tram = {
  id: '7b1c2b3d-0000-4000-8000-000000000001',
  kind: 'tram',
  name: 'Zabłocie',
  lines: ['3', '9'],
  walkMinutes: 4,
  description: 'Towards the river.',
  point: { latitude: 52.405, longitude: 16.926 },
}
const route = {
  id: '7b1c2b3d-0000-4000-8000-000000000002',
  kind: 'route',
  name: 'From the main station',
  lines: [],
  walkMinutes: 15,
  description: null,
  point: null,
}
const carPark = {
  id: '7b1c2b3d-0000-4000-8000-000000000003',
  kind: 'car-park',
  name: 'Hall car park',
  lines: [],
  walkMinutes: 1,
  description: null,
  point: { latitude: 52.407, longitude: 16.927 },
}
const gate = {
  id: '8c1c2b3d-0000-4000-8000-000000000001',
  kind: 'entrance',
  name: 'Main entrance',
  description: 'From the street.',
  openingHours: 'Fri 16:00 – Sun 18:00',
  point: { latitude: 52.4065, longitude: 16.9251 },
}

const offer = (values: object = {}) => ({
  open: true,
  ageBands: { teenFromAge: 13, adultFromAge: 18 },
  guardianConsentFormUrl: 'https://convention.test/consent.pdf',
  merchPreorderDeadline: null,
  seller: {
    name: 'Seller Ltd',
    address: '2 Side St, Poznań',
    registrationNumber: 'KRS 1',
    contactEmail: 'shop@seller.test',
  },
  documents: [{ kind: 'edition-rules', title: 'Rules of the edition', versionId: 'v-rules' }],
  ...values,
})

const view = () =>
  renderWithProviders(<EditionPage />, {
    url: '/convention-a/2027',
    path: '/:tenantSlug/:editionSlug',
  })

const opened = () => screen.findByRole('heading', { name: 'Convention A 2027', level: 1 })

/** A block of the page, found by its heading. */
const section = (name: string) =>
  screen.getByRole('heading', { name, level: 2 }).closest('section')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.convention.mockReset().mockResolvedValue({
    name: 'Convention A',
    defaultLocale: 'pl',
    timezone: 'Europe/Warsaw',
    logo,
  })
  api.edition.mockReset().mockResolvedValue(edition())
  api.myTicket = undefined
  api.myTicketAsked.mockReset()
  api.editions.mockReset().mockResolvedValue([
    edition(),
    edition({
      id: 'e-2026',
      slug: '2026',
      name: 'Convention A 2026',
      startsAt: '2026-06-02T08:00:00.000Z',
      endsAt: '2026-06-04T18:00:00.000Z',
    }),
  ])
  api.partners.mockReset().mockResolvedValue([])
  api.questions.mockReset().mockResolvedValue([
    {
      id: '5a1c2b3d-0000-4000-8000-000000000001',
      question: 'How do I get in?',
      answer:
        'Show the **QR code** at the gate.\n\nThe rules are at https://convention.test/rules.',
    },
    {
      id: '5a1c2b3d-0000-4000-8000-000000000002',
      question: 'Can I come in costume?',
      answer: 'Yes.',
    },
  ])
  api.gettingThere
    .mockReset()
    .mockResolvedValue({ travelOptions: [tram, route, carPark], spots: [gate] })
  api.shopOpen = true
  api.offerPending = false
  api.offer = offer()
  api.shopPreview = false
  api.seen = { settled: true, edition: undefined }
  api.previewParts = {}
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('EditionPage', () => {
  it('waits in the shape of the page, with one status and a block for the name', () => {
    api.convention.mockReset().mockReturnValue(new Promise(() => {}))
    view()

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    // The hero's card of key dates stands from the first frame, under its fixed title.
    expect(screen.getByRole('heading', { level: 2, name: 'Key dates' })).toBeTruthy()
  })

  it('lists the parts of the page in the row its skeleton pictures', async () => {
    view()

    await opened()
    const tabs = screen.getByRole('navigation', { name: 'On this page' })
    expect(tabs.querySelector('ul')?.className).toBe(partTabsClass)
  })

  it('names the edition, and the convention with a link to its page', async () => {
    view()

    expect(await opened()).toBeDefined()
    expect(document.title).toBe('Convention A 2027 · OPOS')
    expect(screen.getByRole('link', { name: 'Convention A' }).getAttribute('href')).toBe(
      '/convention-a',
    )
  })

  it('opens on the dates and the place in short', async () => {
    view()

    const header = (await opened()).closest('header')!
    // Both stand in the hero, which opens the page: no tab stands over it.
    const hero = header.querySelector<HTMLElement>('[data-slot="hero"]')!
    expect(header.firstElementChild).toBe(hero)
    expect(within(hero).getByText(/^Jun 1\s–\s3, 2027$/)).toBeDefined()
    expect(within(hero).getByText('Congress Hall, Poznań')).toBeDefined()
  })

  it("keeps the key dates on a card in the hero, with their hours in the convention's zone", async () => {
    api.offer = offer({ merchPreorderDeadline: '2027-05-20T21:59:00.000Z' })
    view()

    const hero = (await opened()).closest<HTMLElement>('[data-slot="hero"]')!
    const dates = within(hero).getByRole('heading', { name: 'Key dates' }).closest('section')!
    expect(
      [...dates.querySelectorAll('dt')].map((term) => [
        term.textContent,
        term.nextElementSibling!.textContent,
      ]),
    ).toEqual([
      ['May 20', 'Merchandise pre-orders end at 11:59 PM'],
      ['Jun 1', 'Starts at 10:00 AM'],
      ['Jun 3', 'Ends at 8:00 PM'],
    ])
  })

  it('leads under the hero to each part of the page', async () => {
    view()

    await screen.findByRole('heading', { name: 'Frequently asked questions', level: 2 })
    const nav = within(screen.getByRole('navigation', { name: 'On this page' }))
    expect(nav.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '#about',
      '#tickets',
      '#getting-there',
      '#questions',
    ])
    for (const id of ['about', 'tickets', 'getting-there', 'questions']) {
      expect(document.getElementById(id), id).not.toBeNull()
    }
  })

  it("says when the edition takes place, in the convention's time zone, where, and who brings a guardian’s consent", async () => {
    view()

    const when = (await screen.findByText('When')).nextElementSibling!
    expect(when.textContent).toMatch(/^Tuesday, June 1\s–\sThursday, June 3, 2027$/)
    const where = screen.getByText('Where').nextElementSibling!
    expect([...where.querySelectorAll('span')].map((line) => line.textContent)).toEqual([
      'Congress Hall',
      '1 Main St',
      'Poznań',
    ])
    expect(screen.getByText('Age').nextElementSibling!.textContent).toBe(
      'Teens from 13 to 17 bring a guardian’s written consent.',
    )
  })

  it('shows the parts of the venue it has, and nothing of a place when it has none', async () => {
    api.edition.mockResolvedValue(edition({ venueName: null, venueAddress: null }))
    const { unmount } = view()
    const where = (await screen.findByText('Where')).nextElementSibling!
    expect(where.textContent).toBe('Poznań')
    unmount()

    api.edition.mockResolvedValue(
      edition({
        venueName: null,
        venueAddress: null,
        venueCity: null,
        venueLatitude: null,
        venueLongitude: null,
      }),
    )
    api.gettingThere.mockResolvedValue({ travelOptions: [], spots: [] })
    view()
    const heading = await opened()
    expect(screen.queryByText('Where')).toBeNull()
    expect(document.getElementById('getting-there')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Map' })).toBeNull()
    // The hero names the dates alone.
    expect(heading.closest('header')!.textContent).not.toContain('·')
  })

  it('shows no programme, and leads nowhere to one', async () => {
    view()

    await opened()
    expect(screen.queryByRole('heading', { name: 'Programme', level: 2 })).toBeNull()
    expect(document.getElementById('programme')).toBeNull()
    expect(screen.queryByRole('link', { name: 'See the programme' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Programme' })).toBeNull()
  })

  it('leads to the shop and offers the tickets while it is open, and neither of a shop its organizers have not opened', async () => {
    view()

    const link = await screen.findByRole('link', { name: 'Buy a ticket' })
    expect(link.getAttribute('href')).toBe('/convention-a/2027/shop')
    expect(screen.getByRole('region', { name: 'Tickets of the shop' }).id).toBe('tickets')
    expect(document.querySelector('[data-slot=skeleton-action]')).toBeNull()

    cleanup()
    api.shopOpen = false
    view()
    await opened()
    expect(screen.queryByRole('link', { name: 'Buy a ticket' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Tickets' })).toBeNull()
    expect(document.querySelector('[data-slot=skeleton-action]')).toBeNull()
  })

  // docs/specs/0025-account-orders-across-conventions.md, A13.
  it('leads an account that bought a ticket here to it, beside the shop and without it', async () => {
    api.myTicket = '/account/orders/convention-a/order-1'
    view()

    const mine = await screen.findByRole('link', { name: 'My ticket' })
    expect(mine.getAttribute('href')).toBe('/account/orders/convention-a/order-1')
    expect(api.myTicketAsked).toHaveBeenCalledWith('convention-a', 'e-2027')
    const buy = screen.getByRole('link', { name: 'Buy a ticket' })
    expect(buy.compareDocumentPosition(mine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    api.shopOpen = false
    view()
    expect(await screen.findByRole('link', { name: 'My ticket' })).toBeDefined()
    expect(screen.queryByRole('link', { name: 'Buy a ticket' })).toBeNull()

    cleanup()
    api.myTicket = undefined
    view()
    await opened()
    expect(screen.queryByRole('link', { name: 'My ticket' })).toBeNull()
  })

  it("keeps the place of the action in the hero while the shop's offer is read", async () => {
    api.offerPending = true
    view()

    await opened()
    expect(screen.queryByRole('link', { name: 'Buy a ticket' })).toBeNull()
    // The block is silent and inert, so no role sees it: it is told by its slot, in the hero.
    expect(document.querySelector('[data-slot=hero] [data-slot=skeleton-action]')).not.toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  // docs/specs/0021-edition-map.md, D1-D6.
  it('shows the venue on a map with its address, and leads a phone to it', async () => {
    api.edition.mockResolvedValue(edition({ venueNote: 'The car park fills up on Saturday.' }))
    view()

    await opened()
    const travel = within(section('Map'))
    expect(
      travel.getByText(
        'Where the edition takes place, how to get there and what you find on site.',
      ),
    ).toBeDefined()
    expect(travel.getByRole('heading', { name: 'Getting there', level: 3 })).toBeDefined()
    expect(travel.getByRole('button', { name: 'Mark: Congress Hall' }).dataset.at).toBe(
      '52.4064,16.9252',
    )
    expect(travel.getByText('1 Main St')).toBeDefined()
    expect(travel.getByRole('link', { name: 'Take me there' }).getAttribute('href')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=52.4064,16.9252',
    )
    expect(travel.getByRole('link', { name: 'Open in OpenStreetMap' }).getAttribute('href')).toBe(
      'https://www.openstreetmap.org/?mlat=52.4064&mlon=16.9252#map=17/52.4064/16.9252',
    )
    expect(travel.getByText('The car park fills up on Saturday.')).toBeDefined()
  })

  it('lists the travel options in their groups and the spots with their hours', async () => {
    view()

    await opened()
    const travel = within(section('Map'))
    const transport = within(
      travel.getByRole('heading', { name: 'Public transport' }).closest('div')!,
    )
    // An entry leads with its name, then its kind, as its mark on the map stands beside them.
    expect(transport.getByRole('button', { name: /^Zabłocie Tram 3/ }).textContent).toContain(
      '4 min walk',
    )
    expect(transport.getByText('From the main station')).toBeDefined()
    expect(transport.getByText('3')).toBeDefined()
    const byCar = within(travel.getByRole('heading', { name: 'By car and bike' }).closest('div')!)
    expect(byCar.getByRole('button', { name: /^Hall car park Car park/ })).toBeDefined()
    const onSite = within(travel.getByRole('heading', { name: 'On site' }).closest('div')!)
    expect(onSite.getByText('Fri 16:00 – Sun 18:00')).toBeDefined()
    // A route stands on no point: it is no mark, and choosing it has nothing to mark.
    expect(travel.queryByRole('button', { name: /From the main station/ })).toBeNull()
    expect(travel.getAllByRole('button', { name: /^Mark: / })).toHaveLength(4)
  })

  it('marks a choice on the map and in the list, either way (D3)', async () => {
    view()

    await opened()
    const travel = within(section('Map'))
    const entry = travel.getByRole('button', { name: /^Zabłocie Tram/ })
    expect(entry.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(entry)
    expect(entry.getAttribute('aria-pressed')).toBe('true')
    expect(travel.getByTestId('place-map').dataset.chosen).toBe(`travel-${tram.id}`)

    fireEvent.click(travel.getByRole('button', { name: 'Mark: Entrance: Main entrance' }))
    expect(entry.getAttribute('aria-pressed')).toBe('false')
    expect(
      travel.getByRole('button', { name: /^Main entrance Entrance/ }).getAttribute('aria-pressed'),
    ).toBe('true')
  })

  it('brings the map into view for an entry chosen below it, and not for its own mark', async () => {
    view()

    await opened()
    const travel = within(section('Map'))
    const frame = travel.getByTestId('place-map').parentElement!
    const scrolled = vi.fn()
    frame.scrollIntoView = scrolled
    // The map has scrolled out above the screen.
    frame.getBoundingClientRect = () => ({ top: -600, bottom: -100, height: 500 }) as DOMRect
    fireEvent.click(travel.getByRole('button', { name: 'Mark: Entrance: Main entrance' }))
    expect(scrolled).not.toHaveBeenCalled()

    fireEvent.click(travel.getByRole('button', { name: /^Zabłocie Tram/ }))
    expect(scrolled).toHaveBeenCalledOnce()

    // A map in view stays where it is.
    frame.getBoundingClientRect = () => ({ top: 100, bottom: 600, height: 500 }) as DOMRect
    fireEvent.click(travel.getByRole('button', { name: /^Hall car park Car park/ }))
    expect(scrolled).toHaveBeenCalledOnce()
  })

  it('names the venue and the way to lead a phone there before the map', async () => {
    view()

    await opened()
    const travel = within(section('Map'))
    const lead = travel.getByRole('link', { name: 'Take me there' })
    expect(
      lead.compareDocumentPosition(travel.getByTestId('place-map')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('names the pin of a venue with no name and no city as the venue', async () => {
    api.edition.mockResolvedValue(edition({ venueName: null, venueCity: null }))
    view()

    await opened()
    expect(within(section('Map')).getByRole('button', { name: 'Mark: The venue' })).toBeDefined()
  })

  it('names the address with no map and no way there for a venue with no point', async () => {
    api.edition.mockResolvedValue(edition({ venueLatitude: null, venueLongitude: null }))
    api.gettingThere.mockResolvedValue({ travelOptions: [route], spots: [] })
    view()

    await opened()
    const travel = within(section('Map'))
    expect(travel.queryByTestId('place-map')).toBeNull()
    expect(travel.getByText('1 Main St')).toBeDefined()
    expect(travel.queryByRole('link', { name: 'Open in OpenStreetMap' })).toBeNull()
    expect(travel.queryByRole('link', { name: 'Take me there' })).toBeNull()
    expect(travel.getByText('From the main station')).toBeDefined()
  })

  it('shows the way there of an edition with no venue set, and no part with nothing (D5)', async () => {
    const nowhere = {
      venueName: null,
      venueAddress: null,
      venueCity: null,
      venueLatitude: null,
      venueLongitude: null,
    }
    api.edition.mockResolvedValue(edition(nowhere))
    const { unmount } = view()
    await opened()
    expect(await screen.findByRole('link', { name: 'Map' })).toBeDefined()
    expect(within(section('Map')).getByTestId('place-map')).toBeDefined()
    unmount()

    api.gettingThere.mockResolvedValue({ travelOptions: [], spots: [] })
    view()
    await opened()
    expect(document.getElementById('getting-there')).toBeNull()
  })

  it("shows the convention's logo in the hero, small, in the link to the convention's page", async () => {
    view()

    const hero = (await opened()).closest<HTMLElement>('[data-slot="hero"]')!
    const link = within(hero).getByRole('link', { name: 'Convention A' })
    const image = within(link).getByRole('presentation')
    expect(image.getAttribute('src')).toMatch(
      /\/public\/tenants\/convention-a\/logo-files\/0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60\/small$/,
    )
    // Its place is kept before it loads.
    expect([image.getAttribute('width'), image.getAttribute('height')]).toEqual(['48', '24'])
    expect(document.querySelectorAll('img')).toHaveLength(1)
  })

  it('names no organizer of its own: the shop names the seller', async () => {
    view()

    await opened()
    expect(screen.queryByRole('heading', { name: 'Organizer' })).toBeNull()
    expect(screen.queryByText('Seller Ltd')).toBeNull()
  })

  it('lists the documents and the other editions', async () => {
    view()

    await opened()
    const documents = within(section('Documents'))
    expect(
      documents.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Rules of the edition', '/files/convention-a/v-rules'],
      ['Guardian consent form', 'https://convention.test/consent.pdf'],
    ])

    const others = within(section('Other editions'))
    const other = others.getByRole('link', { name: /Convention A 2026/ })
    expect(other.getAttribute('href')).toBe('/convention-a/2026')
    expect(other.textContent).toMatch(/Jun 2\s–\s4, 2026/)
    expect(others.queryByRole('link', { name: /Convention A 2027/ })).toBeNull()
    // It asks ahead for what that edition's page reads once its link is about to be followed.
    fireEvent.focus(other)
    expect(api.prefetchEdition).toHaveBeenCalledWith(
      expect.any(QueryClient),
      'convention-a',
      '2026',
    )
  })

  it('shows no documents or other editions where there are none', async () => {
    api.offer = undefined
    api.editions.mockResolvedValue([edition()])
    view()

    await opened()
    expect(screen.queryByRole('heading', { name: 'Documents', level: 2 })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Other editions', level: 2 })).toBeNull()
    expect(screen.queryByText('Age')).toBeNull()
  })

  // docs/specs/0019-edition-faq.md, D1-D3 and A2.
  it('answers the questions visitors ask, each closed until it is opened', async () => {
    view()

    const faq = within(await screen.findByRole('region', { name: 'Frequently asked questions' }))
    const questions = faq.getAllByRole('group')
    expect(questions.map((question) => question.querySelector('summary')!.textContent)).toEqual([
      'How do I get in?',
      'Can I come in costume?',
    ])
    expect(questions.every((question) => !question.hasAttribute('open'))).toBe(true)
    fireEvent.click(faq.getByText('How do I get in?'))
    expect(questions[0]!.hasAttribute('open')).toBe(true)
    const answer = within(questions[0]!).getAllByRole('paragraph')
    expect([...answer].map((paragraph) => paragraph.textContent)).toEqual([
      'Show the QR code at the gate.',
      'The rules are at https://convention.test/rules.',
    ])
    // docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md
    expect(within(answer[0]!).getByRole('strong').textContent).toBe('QR code')
    const link = faq.getByRole('link', { name: 'https://convention.test/rules' })
    expect(link.getAttribute('href')).toBe('https://convention.test/rules')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
    // The organizers' answers stand here alone: no address of an FAQ elsewhere.
    expect(faq.queryByRole('link', { name: 'Frequently asked questions' })).toBeNull()
  })

  // docs/specs/0019-edition-faq.md, D2.
  it('has no questions and no link to them for an edition that shows none', async () => {
    api.questions.mockResolvedValue([])
    view()

    await screen.findByRole('heading', { name: 'About the edition', level: 2 })
    expect(screen.queryByRole('region', { name: 'Frequently asked questions' })).toBeNull()
    expect(document.getElementById('questions')).toBeNull()
    const nav = within(screen.getByRole('navigation', { name: 'On this page' }))
    expect(nav.queryByRole('link', { name: 'Questions' })).toBeNull()
  })

  // A part the API holds nothing for yet is left out: no screen stands as a placeholder
  // (docs/PRODUCT.md, Design and public image).
  it('holds no place for what the API cannot say yet', async () => {
    view()

    await opened()
    expect(document.querySelector('[data-placeholder]')).toBeNull()
    expect(
      screen.queryByText('The organizers’ description of the edition will stand here.'),
    ).toBeNull()
  })

  // The index card is a thing the page lists, such as a ticket type; a part of the page stands
  // on the paper, under its heading.
  it('draws its parts on the paper, not on cards', async () => {
    api.edition.mockResolvedValue(edition({ venueNote: 'The car park fills up on Saturday.' }))
    view()

    await opened()
    for (const name of ['About the edition', 'Map']) {
      expect(section(name).querySelector('.index-card')).toBeNull()
      expect(section(name).closest('.index-card')).toBeNull()
    }
  })

  // The guests and the calls to take part come with the programme, which is rebuilt: until then
  // the page holds no place for them.
  it('holds no place for the guests or the calls to take part', async () => {
    view()

    await opened()
    for (const name of ['Guests', 'Get involved']) {
      expect(screen.queryByRole('heading', { name, level: 2 }), name).toBeNull()
      expect(screen.queryByRole('link', { name }), name).toBeNull()
    }
    expect(document.getElementById('guests')).toBeNull()
    expect(document.getElementById('get-involved')).toBeNull()
  })

  // docs/specs/0018-edition-partners.md, D1-D5.
  it('shows the partners in their sections, the large ones first, each by its logo or its name', async () => {
    api.partners.mockResolvedValue([
      {
        name: 'Sponsors',
        partners: [
          {
            id: 'press',
            name: 'Dragon Press',
            size: 'large',
            url: 'https://press.example',
            description: 'Board games since 1999.',
            logo: { fileId: 'file-press', width: 600, height: 300 },
          },
          {
            id: 'tavern',
            name: 'Tavern',
            size: 'medium',
            url: null,
            description: 'Coffee and dice.',
            logo: null,
          },
          {
            id: 'workshop',
            name: 'Workshop',
            size: 'small',
            url: null,
            description: 'Shown nowhere.',
            logo: { fileId: 'file-workshop', width: 200, height: 200 },
          },
        ],
      },
      {
        name: 'Media partners',
        partners: [
          { id: 'radio', name: 'Radio', size: 'small', url: null, description: null, logo: null },
        ],
      },
    ])
    view()

    await opened()
    const partners = within(await screen.findByRole('region', { name: 'Partners of the edition' }))
    expect(partners.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Sponsors',
      'Media partners',
    ])
    expect(partners.queryByText('Partner’s logo')).toBeNull()

    const press = partners.getByRole('img', { name: 'Dragon Press' })
    expect(press.getAttribute('src')).toMatch(
      /\/public\/tenants\/convention-a\/partner-files\/file-press\/large$/,
    )
    expect(press.getAttribute('width')).toBe('600')
    const link = partners.getByRole('link', { name: 'Dragon Press' })
    expect(link.getAttribute('href')).toBe('https://press.example')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
    expect(partners.getByText('Board games since 1999.')).toBeDefined()
    // The logo fits its box whatever its proportions: the box holds it in, and it shrinks to it.
    expect(link.className).toMatch(/\bflex\b.*\boverflow-hidden\b/)
    expect(press.className).toMatch(/\bmax-h-full\b/)

    // A partner with no logo stands by its name; a medium one says its description.
    expect(partners.getByText('Tavern')).toBeDefined()
    expect(partners.getByText('Coffee and dice.')).toBeDefined()
    expect(partners.queryByRole('link', { name: 'Tavern' })).toBeNull()

    // A small one shows its logo alone.
    expect(partners.getByRole('img', { name: 'Workshop' }).getAttribute('src')).toMatch(
      /file-workshop\/small$/,
    )
    expect(partners.queryByText('Shown nowhere.')).toBeNull()
    expect([...partners.getAllByRole('listitem')].map((item) => item.textContent)).toEqual([
      'Board games since 1999.',
      'TavernCoffee and dice.',
      '',
      'Radio',
    ])
  })

  it('shows no part of partners for an edition that shows none', async () => {
    view()

    await opened()
    expect(screen.queryByRole('heading', { name: 'Partners of the edition' })).toBeNull()
  })

  it('shows no picture for a convention with no logo', async () => {
    api.convention.mockResolvedValue({
      name: 'Convention A',
      defaultLocale: 'pl',
      timezone: 'Europe/Warsaw',
      logo: null,
    })
    view()

    await opened()
    expect(document.querySelector('img')).toBeNull()
  })

  it('shows the not-found screen for an unknown or unpublished edition', async () => {
    api.edition.mockRejectedValue(notFound())
    view()

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W1-W3 and P2.
  it('shows an unpublished edition to the orgs who see it, saying so, with the parts they read', async () => {
    api.edition.mockRejectedValue(notFound())
    api.questions.mockRejectedValue(notFound())
    api.gettingThere.mockRejectedValue(notFound())
    api.seen = {
      settled: true,
      edition: { ...edition(), isPublished: false, reads: { page: true, shop: true } },
    }
    api.previewParts = {
      questions: [{ id: 'q-1', question: 'Is there a cloakroom?', answer: 'Yes.' }],
      gettingThere: { travelOptions: [tram], spots: [] },
      partners: [],
    }
    api.shopOpen = false
    api.shopPreview = true
    view()

    expect(await opened()).toBeDefined()
    expect(document.title).toBe('Convention A 2027 · OPOS')
    expect(screen.getByRole('status').textContent).toBe('Not published. Shop not open.')
    const faq = within(screen.getByRole('region', { name: 'Frequently asked questions' }))
    expect(faq.getByText('Is there a cloakroom?')).toBeDefined()
    expect(screen.getByRole('link', { name: 'Buy a ticket' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop',
    )
    expect(screen.getByRole('region', { name: 'Tickets of the shop' })).toBeDefined()
  })

  it('leaves out of an unpublished edition the parts the org does not read', async () => {
    api.edition.mockRejectedValue(notFound())
    api.questions.mockRejectedValue(notFound())
    api.gettingThere.mockRejectedValue(notFound())
    api.partners.mockRejectedValue(notFound())
    api.seen = {
      settled: true,
      edition: { ...edition(), isPublished: false, reads: { page: false, shop: false } },
    }
    api.offer = undefined
    view()

    await opened()
    expect(screen.getByRole('status').textContent).toBe('Not published.')
    expect(screen.queryByRole('heading', { name: 'Frequently asked questions' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Buy a ticket' })).toBeNull()
    expect(document.getElementById('tickets')).toBeNull()
  })

  it('says nothing of a published edition and an open shop', async () => {
    view()

    await opened()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says an edition is not there only once it is known what the account sees', async () => {
    api.edition.mockRejectedValue(notFound())
    api.seen = { settled: false, edition: undefined }
    const { rerender } = view()

    await waitFor(() => expect(api.edition).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull()

    api.seen = { settled: true, edition: undefined }
    rerender(<EditionPage />)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })

  it('shows any other failure as an error', async () => {
    api.edition.mockRejectedValue(new ORPCError('server.error', { status: 500 }))
    view()

    expect(await screen.findByRole('alert')).toBeDefined()
  })
})
