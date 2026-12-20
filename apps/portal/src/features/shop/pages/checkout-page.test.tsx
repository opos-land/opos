import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { i18n } from '@lingui/core'
import { MAX_ORDER_TOTAL_MINOR } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { focusManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import type * as preview from '../../preview'
import { useSession } from '../../../shared/lib/session'
import { type Draft, emptyDraft, loadDraft, saveDraft } from '../model/checkout'
import { CheckoutPage } from './checkout-page'
import { ids, offer } from './offer.fixture'

const api = vi.hoisted(() => ({
  offer: vi.fn(),
  place: vi.fn(),
  botCheck: vi.fn(),
  mine: vi.fn(),
  quote: vi.fn(),
  start: vi.fn(),
  leave: vi.fn(),
  notify: vi.fn(),
  edition: vi.fn(),
  previewOffer: vi.fn(),
  /** The edition as its orgs see it before it is public, once it is known. */
  seen: { settled: true, edition: undefined as object | undefined },
}))

vi.mock('../api/shop', () => ({
  conventionOptions: () => ({
    queryKey: ['convention'],
    queryFn: () => ({ name: 'Convention A', timezone: 'Europe/Warsaw', logo: null }),
  }),
  editionOptions: () => ({ queryKey: ['edition'], queryFn: api.edition }),
  offerOptions: () => ({ queryKey: ['offer'], queryFn: api.offer }),
  offerKey: () => ['offer'],
  placeOrder: api.place,
  passBotCheck: api.botCheck,
  myOrdersOptions: (slug: string) => ({
    queryKey: ['my-orders', slug],
    queryFn: () => api.mine(slug) as unknown,
  }),
  discountQuoteOptions: (
    _: object,
    cart: object,
    discountCode: string,
    extendsOrderId?: string,
    test = false,
  ) => ({
    queryKey: ['quote', cart, discountCode, extendsOrderId ?? null, test],
    // The order a "Buy more" checkout adds to is named only by such a checkout, and a test
    // order is priced as one only by a test's.
    queryFn: () =>
      (test
        ? api.quote(cart, discountCode, 'test')
        : extendsOrderId === undefined
          ? api.quote(cart, discountCode)
          : api.quote(cart, discountCode, extendsOrderId)) as unknown,
  }),
  startPaymentAttempt: api.start,
}))
// Who sees what before the edition is public has tests of its own; the notice is shown as it is.
vi.mock('../../preview', async (original) => {
  const actual = await original<typeof preview>()
  return {
    ...actual,
    usePreviewEdition: () => api.seen,
    // The key is the real one, which the offer kept between two moments rests on.
    previewOfferOptions: (slug: string, editionId: string, at?: string) => ({
      queryKey: actual.previewOfferOptions(slug, editionId, at).queryKey,
      queryFn: () => api.previewOffer(at) as unknown,
    }),
  }
})
/** The offer as its orgs see it before the shop is public: now, and the moments it changes at. */
const previewed = (
  changes: Parameters<typeof offer>[0] = {},
  moments = ['2026-12-10T12:00:00.000Z'],
) => ({ ...offer(changes), at: moments[0] ?? '2026-12-10T12:00:00.000Z', moments })

vi.mock('../model/leave', () => ({ leaveTo: api.leave }))
vi.mock('../../../shared/lib/notify', () => ({ notifyFailure: api.notify }))

const shop = '/convention-a/2027/shop'

const view = (search = `?ticketType=${ids.standard}`) =>
  renderWithProviders(
    <Routes>
      <Route path="/:tenantSlug/:editionSlug/shop" element={<p>The shop</p>} />
      <Route path="/login" element={<p>The sign-in</p>} />
      <Route path="/:tenantSlug/:editionSlug/shop/checkout" element={<CheckoutPage />} />
      <Route path="/:tenantSlug/:editionSlug/shop/result/:orderId" element={<p>The result</p>} />
    </Routes>,
    { url: `${shop}/checkout${search}` },
  )

const account = {
  id: 'account-1',
  email: 'jan@example.test',
  firstName: 'Jan',
  lastName: 'Kowal',
}

/** A checkout the tab holds, as a buyer left it. */
const kept = (changes: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(ids.standard),
  holderName: 'Ada',
  ageBand: 'adult',
  email: 'ada@example.test',
  emailConfirmation: 'ada@example.test',
  answers: { [ids.city]: 'Poznań' },
  asVisitor: true,
  ...changes,
})

/** The terms as a buyer accepted them: with the version of the document the offer shows. */
const termsAccepted = { consentId: ids.terms, documentVersionId: ids.termsVersion }

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** The choices of a group of radio buttons, such as the age bands. */
const group = (name: string) => screen.getByRole('radiogroup', { name })
/** Chooses one choice of a group of radio buttons. */
const choose = (name: string, choice: RegExp) =>
  fireEvent.click(within(group(name)).getByRole('radio', { name: choice }))
const ADULT = /^Adult/
const checked = (radio: HTMLElement) => radio.getAttribute('aria-checked') === 'true'
const stepHeading = (name: string) => screen.findByRole('heading', { name, level: 2 })
/** The shop's refusal of the placement key an order was sent with. */
const keyRefused = () =>
  new ORPCError('request.invalid', { status: 400, data: { field: 'placementKey' } })
/** The placement key of each order sent to the shop, in the order they were sent. */
const sentKeys = () =>
  api.place.mock.calls.map((call) => (call[1] as { placementKey?: string }).placementKey)

/** Fills the first step as a visitor does and goes on. */
async function fillHolder() {
  press('Continue without an account')
  type(/name or nickname/, 'Ada')
  choose('Age band', ADULT)
  type('Email address', 'ada@example.test')
  type('Repeat the email address', 'ada@example.test')
  type('City you travel from', 'Poznań')
  press('Next')
  await stepHeading('Add-ons')
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  window.sessionStorage.clear()
  useSession.setState({ status: 'ready', account: null })
  api.offer.mockReset().mockResolvedValue(offer())
  let solved = 0
  api.botCheck.mockReset().mockImplementation(() => Promise.resolve(`solved-${++solved}`))
  api.place.mockReset().mockResolvedValue({
    orderId: 'order-1',
    number: 'ABCDEFGHJK',
    status: 'awaiting-payment',
    totalMinor: 12000,
    resultToken: 'token-1',
  })
  api.quote.mockReset()
  api.mine.mockReset().mockResolvedValue([])
  api.start.mockReset().mockResolvedValue({ redirectUrl: 'https://provider.test/pay/1' })
  api.leave.mockReset()
  api.notify.mockReset()
  api.edition
    .mockReset()
    .mockResolvedValue({ id: 'edition-1', slug: '2027', name: 'Convention A 2027' })
  api.previewOffer.mockReset()
  api.seen = { settled: true, edition: undefined }
})

afterEach(cleanup)

/** What a visitor whose ticket is free reads about the account it needs. */
const ACCOUNT_NEEDED =
  'A free ticket needs an accountA free ticket is ordered only from an account, which holds one free ticket for each edition. Sign in or create an account to place the order.'
/** What a visitor whose order of merchandise alone comes to nothing to pay reads instead. */
const FREE_ORDER_ACCOUNT_NEEDED =
  'A free order needs an accountFor security, the QR code of a free order is sent only to the confirmed email address of an account. Sign in or create an account to place the order.'

/**
 * A link drawn as an outline button shows the outline's border: its classes merged, as a button's
 * are, the transparent border of every button gives way to it.
 */
const expectOutlined = (link: HTMLElement) => {
  expect(link.classList.contains('border-input')).toBe(true)
  expect(link.classList.contains('border-transparent')).toBe(false)
}

/** The one place that says so: a screen reader reads it once. */
const accountNeeded = () => {
  const told = screen
    .queryAllByRole('status')
    .filter((status) => /^A free (ticket|order) needs an account/.test(status.textContent ?? ''))
  expect(told).toHaveLength(1)
  return told[0]!
}

describe('CheckoutPage', () => {
  it('names itself while it waits, with one status and none of the steps', () => {
    api.edition.mockReturnValue(new Promise(() => {}))
    view()

    expect(screen.getByRole('heading', { name: 'Checkout', level: 1 })).toBeDefined()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('navigation', { name: 'Steps of the order' })).toBeNull()
  })

  // The hero keeps the places of what is ordered and of the steps, so it does not grow when they come.
  it('holds the places of what is ordered and of the steps while it waits', () => {
    api.edition.mockReturnValue(new Promise(() => {}))
    const { container } = view()

    const hero = container.querySelector('[data-slot=hero]')!
    expect(hero.querySelector('[data-slot=skeleton-extra]')).not.toBeNull()
    const steps = container.querySelector('[data-slot=skeleton-steps]')!
    expect(hero.contains(steps)).toBe(false)
    expect(steps.closest('header')).not.toBeNull()
    expect(steps.querySelectorAll('[data-slot=skeleton]').length).toBeGreaterThan(1)
  })

  it('shows the steps with the current one marked, the ticket type and the running total', async () => {
    view()

    expect(await stepHeading('Ticket holder')).toBeDefined()
    expect(document.title).toBe('Checkout · OPOS')
    const steps = within(screen.getByRole('navigation', { name: 'Steps of the order' }))
    expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1. Ticket holder',
      '2. Add-ons',
      '3. Merch',
      '4. Summary',
    ])
    expect(steps.getByText('1. Ticket holder').getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('Standard')).toBeDefined()
    expect(screen.getByText(/Total: .*120[.,]00/)).toBeDefined()
  })

  it('names the ticket type in its hero, with the way back to the shop, and goes back to a step that is done from the steps under it', async () => {
    view()

    await stepHeading('Ticket holder')
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!
    expect(within(header).getByRole('link', { name: 'Back to the shop' })).toBeDefined()
    const hero = header.querySelector<HTMLElement>('[data-slot="hero"]')!
    expect(header.firstElementChild).toBe(hero)
    // What is being ordered is named in the mustard dark enough to be read on the paper.
    expect(within(hero).getByText('Standard').className).toContain('text-mark')
    const steps = within(header).getByRole('navigation', { name: 'Steps of the order' })
    // No step is done yet: there is none to go back to.
    expect(within(steps).queryByRole('button')).toBeNull()

    await fillHolder()
    expect(within(steps).getByText('2. Add-ons').getAttribute('aria-current')).toBe('step')
    expect(within(steps).queryByRole('button', { name: '3. Merch' })).toBeNull()
    // A phone numbers the other steps alone, on pills wide enough not to read as round marks.
    const done = within(steps).getByRole('button', { name: '1. Ticket holder' })
    const ahead = within(steps).getByText('3').closest('li')!
    for (const pill of [done, ahead]) expect(pill.className).toContain('max-lg:min-w-12')
    fireEvent.click(done)

    expect(await stepHeading('Ticket holder')).toBeDefined()
    expect(screen.getByLabelText(/name or nickname/)).toHaveProperty('value', 'Ada')
  })

  // Before the email is asked: go on without an account, or sign in or create one.
  it('offers a buyer who is not signed in to go on without an account, sign in or create one', async () => {
    view()
    await stepHeading('Ticket holder')

    expect(screen.queryByLabelText('Email address')).toBeNull()
    const back = encodeURIComponent(`${shop}/checkout?ticketType=${ids.standard}`)
    const signIn = screen.getByRole('link', { name: 'Sign in' })
    expect(signIn.getAttribute('href')).toBe(`/login?redirect=${back}`)
    expectOutlined(signIn)
    const create = screen.getByRole('link', { name: 'Create an account' })
    expect(create.getAttribute('href')).toBe(`/register?redirect=${back}`)
    expectOutlined(create)

    press('Continue without an account')
    expect(screen.getByLabelText('Email address')).toBeDefined()
  })

  it('shows no error before the buyer tried to go on, then each field’s own, the first focused', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    expect(screen.queryByText('Fill in this field.')).toBeNull()
    press('Next')

    // The name may stay empty, and the adult age band is chosen from the start.
    expect((await screen.findAllByText('Fill in this field.')).length).toBe(3)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email address')))
    // Still on the first step.
    expect(screen.getByRole('heading', { name: 'Ticket holder', level: 2 })).toBeDefined()

    type(/name or nickname/, 'Ada')
    choose('Age band', ADULT)
    type('Email address', 'ada@example.test')
    type('Repeat the email address', 'other@example.test')
    type('City you travel from', 'Poznań')
    press('Next')
    expect(await screen.findByText('Emails do not match.')).toBeDefined()
  })

  // Nobody has to be named, and most ticket holders are adults: the email alone is typed.
  it('marks the name as optional, starts with the adult age band and goes on with no name', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    expect(screen.getByLabelText('Ticket holder’s name or nickname (optional)')).toBeDefined()
    expect(checked(within(group('Age band')).getByRole('radio', { name: ADULT }))).toBe(true)
    type('Email address', 'ada@example.test')
    type('Repeat the email address', 'ada@example.test')
    type('City you travel from', 'Poznań')
    press('Next')

    await stepHeading('Add-ons')
    expect(loadDraft('convention-a', '2027')).toMatchObject({ holderName: '', ageBand: 'adult' })
  })

  it('tells a child and a teen what their age band asks for', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    choose('Age band', /^Child/)
    expect(screen.getByText('A child enters only with a guardian present.')).toBeDefined()
    choose('Age band', /^Teen/)
    expect(screen.getByText(/guardian’s consent on paper/)).toBeDefined()
    expect(
      screen.getByRole('link', { name: 'Download the guardian consent form' }).getAttribute('href'),
    ).toBe('https://convention.test/consent.pdf')
  })

  describe('the age band messages and blocks of the edition', () => {
    const settings = (changes: Partial<ReturnType<typeof offer>['ageBandSettings']>) => ({
      ...offer().ageBandSettings,
      ...changes,
    })
    /** An edition with a senior age, whose paid ticket type also sells to seniors. */
    const withSeniors = (changes: Partial<ReturnType<typeof offer>> = {}) => {
      const base = offer()
      return offer({
        ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
        ticketTypes: [
          { ...base.ticketTypes[0]!, ageBands: ['child', 'teen', 'adult', 'senior'] },
          ...base.ticketTypes.slice(1),
          {
            ...base.ticketTypes[0]!,
            id: 'free-senior',
            name: 'Senior pass',
            priceMinor: 0,
            supporterPrices: [],
            perks: [],
            ageBands: ['senior'],
            addOnIds: [],
            merchandiseItemIds: [ids.shirt],
          },
        ],
        ...changes,
      })
    }

    it('offers the senior band, with its years, only where the edition sets its age', async () => {
      api.offer.mockResolvedValue(withSeniors())
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')

      expect(
        within(group('Age band'))
          .getAllByRole('radio')
          .map((radio) => radio.closest('label')!.textContent),
      ).toEqual(['Childunder 13', 'Teen13 to 17', 'Adult18 to 64', 'Senior65 and over'])
    })

    it('shows the message of the band chosen, a teen’s beside the guardian notice', async () => {
      api.offer.mockResolvedValue(
        withSeniors({
          ageBandSettings: settings({ teen: { blocked: false, message: 'Teens bring a form.' } }),
        }),
      )
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')

      expect(screen.queryByText('Teens bring a form.')).toBeNull()
      choose('Age band', /^Teen/)
      expect(screen.getByText('Teens bring a form.')).toBeDefined()
      // Under the band's title, as the shop shows a blocked band's message.
      expect(screen.getByText('Teen, 13 to 17')).toBeDefined()
      expect(screen.getByText(/guardian’s consent on paper/)).toBeDefined()
      choose('Age band', ADULT)
      expect(screen.queryByText('Teens bring a form.')).toBeNull()
    })

    it('stops a blocked band with its message in place of the rest of the step', async () => {
      api.offer.mockResolvedValue(
        withSeniors({
          ageBandSettings: settings({ child: { blocked: true, message: 'Children enter free.' } }),
        }),
      )
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')

      choose('Age band', /^Child/)
      expect(screen.getByText('Children enter free.')).toBeDefined()
      expect(screen.getByText('Child, under 13')).toBeDefined()
      expect(screen.queryByLabelText('Email address')).toBeNull()
      expect(screen.queryByLabelText('City you travel from')).toBeNull()
      expect(screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(true)

      choose('Age band', ADULT)
      expect(screen.queryByText('Children enter free.')).toBeNull()
      expect(screen.getByLabelText('Email address')).toBeDefined()
    })

    it('never stops an order of merchandise alone for a blocked band', async () => {
      api.offer.mockResolvedValue(
        withSeniors({
          ageBandSettings: settings({ child: { blocked: true, message: 'Children enter free.' } }),
        }),
      )
      saveDraft('convention-a', '2027', kept({ ticketTypeId: null, ageBand: 'child' }))
      view('?ticketType=none')
      await stepHeading('Buyer')

      expect(screen.queryByText('Children enter free.')).toBeNull()
      expect(screen.getByLabelText('Email address')).toBeDefined()
      type('Email address', 'ada@example.test')
      type('Repeat the email address', 'ada@example.test')
      expect(screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(false)
    })

    it('does not start on the adult band when the edition blocks it', async () => {
      api.offer.mockResolvedValue(
        withSeniors({
          ageBandSettings: settings({ adult: { blocked: true, message: 'No adults.' } }),
        }),
      )
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')

      expect(within(group('Age band')).getAllByRole('radio').some(checked)).toBe(false)
    })

    it('offers the free ticket type, and switching keeps what was entered', async () => {
      api.offer.mockResolvedValue(withSeniors())
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')
      type('Ticket holder’s name or nickname (optional)', 'Ada')
      expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull()

      choose('Age band', /^Senior/)
      // The name stands in the sentence; a button holds a short word, whatever the length of the
      // name, and is named in full for assistive technology.
      expect(
        screen.getByText('A free ticket type is sold for this age band: Senior pass.'),
      ).toBeDefined()
      expect(screen.getByRole('button', { name: 'Switch to Senior pass' }).textContent).toBe(
        'Switch',
      )
      expect(screen.getByRole('button', { name: 'Keep Standard' }).textContent).toBe('Keep')
      press('Switch to Senior pass')

      expect(screen.getByRole('heading', { name: 'Senior pass', level: 3 })).toBeDefined()
      expect(
        screen.getByLabelText<HTMLInputElement>('Ticket holder’s name or nickname (optional)')
          .value,
      ).toBe('Ada')
      expect(checked(within(group('Age band')).getByRole('radio', { name: /^Senior/ }))).toBe(true)
      expect(loadDraft('convention-a', '2027')).toMatchObject({
        ticketTypeId: 'free-senior',
        holderName: 'Ada',
        ageBand: 'senior',
      })
      // On the free ticket type there is nothing cheaper to offer.
      expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull()
    })

    it('lets the buyer keep the paid ticket type', async () => {
      api.offer.mockResolvedValue(withSeniors())
      view()
      await stepHeading('Ticket holder')
      press('Continue without an account')
      choose('Age band', /^Senior/)

      press('Keep Standard')

      expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull()
      expect(loadDraft('convention-a', '2027')).toMatchObject({ ticketTypeId: ids.standard })
    })

    // Each of several free ticket types is named beside its own button.
    it('lists several free ticket types, each with its own button', async () => {
      const user = userEvent.setup()
      const seniors = withSeniors()
      const free = seniors.ticketTypes.find((type) => type.id === 'free-senior')!
      api.offer.mockResolvedValue({
        ...seniors,
        ticketTypes: [...seniors.ticketTypes, { ...free, id: 'free-day', name: 'Senior day' }],
      })
      view()
      await stepHeading('Ticket holder')
      await user.click(screen.getByRole('button', { name: 'Continue without an account' }))

      await user.click(within(group('Age band')).getByRole('radio', { name: /^Senior/ }))

      expect(screen.getByText('Free ticket types are sold for this age band:')).toBeDefined()
      const rows = screen
        .getAllByRole('listitem')
        .filter((row) => within(row).queryByRole('button', { name: /^Switch to/ }))
      expect(rows.map((row) => row.textContent)).toEqual(['Senior passSwitch', 'Senior daySwitch'])
      await user.click(screen.getByRole('button', { name: 'Switch to Senior day' }))
      expect(loadDraft('convention-a', '2027')).toMatchObject({ ticketTypeId: 'free-day' })
    })

    it('does not offer the free ticket type again once the buyer kept the paid one', async () => {
      const user = userEvent.setup()
      api.offer.mockResolvedValue(withSeniors())
      view()
      await stepHeading('Ticket holder')
      await user.click(screen.getByRole('button', { name: 'Continue without an account' }))
      await user.click(within(group('Age band')).getByRole('radio', { name: /^Senior/ }))
      await user.click(screen.getByRole('button', { name: 'Keep Standard' }))
      await user.type(screen.getByLabelText('Email address'), 'ada@example.test')
      await user.type(screen.getByLabelText('Repeat the email address'), 'ada@example.test')
      await user.type(screen.getByLabelText('City you travel from'), 'Poznań')
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await stepHeading('Add-ons')

      await user.click(screen.getByRole('button', { name: 'Back' }))

      await stepHeading('Ticket holder')
      expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull()
    })

    describe('a band the ticket type is not sold for', () => {
      /** An edition with a senior age whose paid ticket type is not sold to seniors. */
      const notForSeniors = () => {
        const seniors = withSeniors()
        const [paid, ...rest] = seniors.ticketTypes
        return {
          ...seniors,
          ticketTypes: [{ ...paid!, ageBands: ['child', 'teen', 'adult'] }, ...rest],
        }
      }
      const next = () => screen.getByRole('button', { name: 'Next' })
      type User = ReturnType<typeof userEvent.setup>
      const click = (user: User, name: string) => user.click(screen.getByRole('button', { name }))
      const pick = (user: User, band: RegExp) =>
        user.click(within(group('Age band')).getByRole('radio', { name: band }))
      /** The first step of a visitor, as far as its fields. */
      const begin = async (search?: string) => {
        const user = userEvent.setup()
        view(search)
        await stepHeading('Ticket holder')
        await click(user, 'Continue without an account')
        return user
      }
      const NOT_SOLD = /This ticket type is not sold for this age band\./

      // C9: refused, naming the ticket types that allow it, before the buyer fills in the rest.
      it('is stopped as soon as it is chosen, naming the ticket types sold for it', async () => {
        api.offer.mockResolvedValue(notForSeniors())
        const user = await begin()
        expect(next().hasAttribute('disabled')).toBe(false)

        await pick(user, /^Senior/)
        expect(
          screen.getByText(
            'This ticket type is not sold for this age band. Ticket types sold for it: Senior pass.',
          ),
        ).toBeDefined()
        expect(next().hasAttribute('disabled')).toBe(true)
        // The rest of the step stays: another band or another ticket type takes the buyer on.
        expect(screen.getByLabelText('Email address')).toBeDefined()
        // No other field shows an error before the buyer tried to go on.
        expect(screen.queryByText('Fill in this field.')).toBeNull()

        await pick(user, ADULT)
        expect(screen.queryByText(NOT_SOLD)).toBeNull()
        expect(next().hasAttribute('disabled')).toBe(false)
      })

      it('says so alone where no ticket type on sale is sold for it', async () => {
        api.offer.mockResolvedValue(
          offer({ ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 } }),
        )
        const user = await begin()

        await pick(user, /^Senior/)
        expect(screen.getByText('This ticket type is not sold for this age band.')).toBeDefined()
        expect(next().hasAttribute('disabled')).toBe(true)
      })

      // A8: the paid ticket type cannot be kept for a band it is not sold for.
      it('is offered the free ticket type to switch to, and not the paid one to keep', async () => {
        api.offer.mockResolvedValue(notForSeniors())
        const user = await begin()

        await pick(user, /^Senior/)
        expect(screen.queryByRole('button', { name: 'Keep Standard' })).toBeNull()
        await click(user, 'Switch to Senior pass')

        expect(screen.getByRole('heading', { name: 'Senior pass', level: 3 })).toBeDefined()
        expect(screen.queryByText(NOT_SOLD)).toBeNull()
        expect(next().hasAttribute('disabled')).toBe(false)
      })

      it('is offered each of several free ticket types, and still not the paid one to keep', async () => {
        const seniors = notForSeniors()
        const free = seniors.ticketTypes.find((type) => type.id === 'free-senior')!
        api.offer.mockResolvedValue({
          ...seniors,
          ticketTypes: [...seniors.ticketTypes, { ...free, id: 'free-day', name: 'Senior day' }],
        })
        const user = await begin()

        await pick(user, /^Senior/)
        expect(
          screen.getAllByRole('button', { name: /^Switch to/ }).map((button) => button.ariaLabel),
        ).toEqual(['Switch to Senior pass', 'Switch to Senior day'])
        expect(screen.queryByRole('button', { name: /^Keep/ })).toBeNull()
      })
    })

    it('starts on the only age band the ticket type is sold for', async () => {
      api.offer.mockResolvedValue(withSeniors())
      const user = userEvent.setup()
      view('?ticketType=free-senior')
      await stepHeading('Ticket holder')
      await user.click(screen.getByRole('button', { name: 'Continue without an account' }))

      expect(checked(within(group('Age band')).getByRole('radio', { name: /^Senior/ }))).toBe(true)
      expect(loadDraft('convention-a', '2027')).toMatchObject({ ageBand: 'senior' })
    })
  })

  // A signed-in buyer's email is the account's, and the name is filled in from the account.
  it('asks a signed-in buyer no email and fills in the name from the account', async () => {
    useSession.setState({ status: 'ready', account: account as never })
    view()
    await stepHeading('Ticket holder')

    expect(screen.queryByRole('button', { name: 'Continue without an account' })).toBeNull()
    expect(screen.queryByLabelText('Email address')).toBeNull()
    expect(screen.getByText('jan@example.test')).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe('Jan Kowal')
  })

  // C19: a sign-out clears the checkout, also one the tab did not see, as when it was asleep or
  // restored after its session ended. What an account entered is shown to nobody else.
  it('begins anew in a tab that kept the checkout of an account it no longer shows', async () => {
    const theirs = kept({
      step: 'summary',
      holderName: 'Jan Kowal',
      email: '',
      emailConfirmation: '',
      asVisitor: false,
    })
    saveDraft('convention-a', '2027', theirs, account.id)
    view()

    expect(await stepHeading('Ticket holder')).toBeDefined()
    press('Continue without an account')
    expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe('')
    cleanup()

    saveDraft('convention-a', '2027', theirs, account.id)
    const other = { ...account, id: 'account-2', firstName: 'Ewa', lastName: 'Nowak' }
    useSession.setState({ status: 'ready', account: other as never })
    view()

    expect(await stepHeading('Ticket holder')).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe('Ewa Nowak')
  })

  // C3: signing in keeps everything already entered, and the checkout is the account's from then.
  it('goes on with what a visitor entered once they sign in, as the account’s own', async () => {
    saveDraft('convention-a', '2027', kept({ step: 'add-ons' }))
    useSession.setState({ status: 'ready', account: account as never })
    view()

    expect(await stepHeading('Add-ons')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Sleeping room/ }))
    expect(loadDraft('convention-a', '2027')).toBeNull()
    expect(loadDraft('convention-a', '2027', undefined, account.id)).toMatchObject({
      holderName: 'Ada',
      addOnIds: [ids.room],
    })
  })

  // What the first step asks holds again when the order is placed: a checkout that reaches
  // the Summary without it goes back there, with the field marked, and places nothing.
  it('returns a buyer whose first step does not hold from the Summary, and places nothing', async () => {
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        email: '',
        emailConfirmation: '',
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')

    expect(await stepHeading('Ticket holder')).toBeDefined()
    expect(screen.getAllByText('Fill in this field.')).toHaveLength(2)
    expect(api.place).not.toHaveBeenCalled()
  })

  it('stops a signed-in buyer whose account email the provider cannot take, and says so', async () => {
    const long = `${'a'.repeat(39)}@example.test`
    useSession.setState({ status: 'ready', account: { ...account, email: long } as never })
    view()
    await stepHeading('Ticket holder')

    expect(screen.getByRole('alert').textContent).toMatch(/cannot take an email address as long/)
    choose('Age band', ADULT)
    type('City you travel from', 'Poznań')
    press('Next')

    expect(screen.getByRole('heading', { name: 'Ticket holder', level: 2 })).toBeDefined()
  })

  it('parts the first step into the ticket, its holder, the contact and the convention’s questions', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    const part = (name: string) => screen.getByRole('region', { name })
    const parts = [
      part('Standard'),
      part('Ticket holder’s details'),
      part('Contact'),
      part('Questions from the convention'),
    ]
    expect(within(parts[0]!).getByText('Entry to every programme item.')).toBeDefined()
    expect(within(parts[0]!).getByRole('radiogroup', { name: 'Price' })).toBeDefined()
    expect(within(parts[1]!).getByLabelText(/name or nickname/)).toBeDefined()
    expect(within(parts[1]!).getByRole('radiogroup', { name: 'Age band' })).toBeDefined()
    expect(within(parts[2]!).getByLabelText('Email address')).toBeDefined()
    expect(within(parts[3]!).getByLabelText('City you travel from')).toBeDefined()
    // In the order they are filled in.
    for (const [at, next] of parts.slice(1).entries()) {
      expect(
        parts[at]!.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
  })

  // docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md
  it('shows the description of the ticket type formatted, as the organizers wrote it', async () => {
    api.offer.mockResolvedValue(
      offer({
        ticketTypes: offer().ticketTypes.map((type) =>
          type.id === ids.standard
            ? { ...type, longDescription: 'Entry to **every** programme item.\n\n- A bag' }
            : type,
        ),
      }),
    )
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    const about = screen.getByRole('region', { name: 'Standard' })
    expect(within(about).getByText('every').tagName).toBe('STRONG')
    expect(within(about).getByText('A bag').tagName).toBe('LI')
  })

  // docs/specs/0033-ticket-type-notice.md, N3 to N5.
  it('shows the notice of the ticket type in a box of its kind, above its description', async () => {
    const user = userEvent.setup()
    view()
    await stepHeading('Ticket holder')
    await user.click(screen.getByRole('button', { name: 'Continue without an account' }))

    const about = screen.getByRole('region', { name: 'Standard' })
    const notice = within(about).getByRole('note', { name: 'Warning' })
    expect(notice.querySelector('svg')).not.toBeNull()
    expect(within(notice).getByText('submitted').tagName).toBe('STRONG')
    expect(within(notice).queryByRole('heading')).toBeNull()
    const description = within(about).getByText('Entry to every programme item.')
    expect(notice.compareDocumentPosition(description)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows the section of a ticket type whose notice is all it has to say', async () => {
    api.offer.mockResolvedValue(
      offer({
        ticketTypes: offer().ticketTypes.map((type) =>
          type.id === ids.standard
            ? {
                ...type,
                longDescription: '',
                perks: [],
                supporterPrices: [],
                discountsExcluded: false,
              }
            : type,
        ),
      }),
    )
    const user = userEvent.setup()
    view()
    await stepHeading('Ticket holder')
    await user.click(screen.getByRole('button', { name: 'Continue without an account' }))

    const about = screen.getByRole('region', { name: 'Standard' })
    expect(within(about).getByRole('note', { name: 'Warning' }).textContent).toBe(
      'Wait with buying it if you submitted a programme item.',
    )
  })

  it('shows no box for a ticket type with no notice', async () => {
    const user = userEvent.setup()
    view(`?ticketType=${ids.supporter}`)
    await stepHeading('Ticket holder')
    await user.click(screen.getByRole('button', { name: 'Continue without an account' }))

    expect(screen.queryByRole('note')).toBeNull()
  })

  it('files each item of merchandise on a card under its price, its pictures opening large', async () => {
    const files = (n: number) => ({
      fileId: `0198c1a0-0000-7000-8000-00000000010${n}`,
      width: 600,
      height: 600,
    })
    api.offer.mockResolvedValue(
      offer({
        items: offer().items.map((item) =>
          item.id === ids.shirt ? { ...item, pictures: [files(1), files(2)] } : item,
        ),
      }),
    )
    saveDraft('convention-a', '2027', kept({ step: 'merch' }))
    view()
    await stepHeading('Merch')
    // What the ticket includes is said on its first step, not again among the items.
    expect(screen.queryByText('A badge with your name')).toBeNull()

    const shirt = screen.getByRole('heading', { name: 'T-shirt' }).closest('li')!
    expect(within(shirt).getByText(/80[.,]00/).className).toContain('index-tab')
    // Each axis is a choice of its own under its name; the quantity's short label stands over
    // its field, and the item's name is read with it.
    expect(within(shirt).getByRole('radiogroup', { name: 'Size' })).toBeDefined()
    expect(within(shirt).getByText('Quantity', { selector: 'label' })).toBeDefined()
    expect(within(shirt).getByLabelText('Quantity of T-shirt')).toBeDefined()
    fireEvent.click(
      within(shirt).getByRole('button', { name: 'Enlarge the picture of T-shirt, 2 of 2' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'T-shirt' })
    expect(within(dialog).getByRole('img').getAttribute('src')).toMatch(/0000000102\/large$/)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next picture' }))
    expect(within(dialog).getByRole('img').getAttribute('src')).toMatch(/0000000101\/large$/)
  })

  it('parts the Summary into what is ordered, the discount and the consents', async () => {
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    const ordered = screen.getByRole('region', { name: 'In your order' })
    expect(within(ordered).getByRole('rowheader', { name: 'Total due' })).toBeDefined()
    expect(
      within(screen.getByRole('region', { name: 'Discount' })).getByLabelText('Discount code'),
    ).toBeDefined()
    expect(
      within(screen.getByRole('region', { name: 'Consents' })).getByRole('button', {
        name: 'Select all required',
      }),
    ).toBeDefined()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R2, R3, R9 and R10.
  it('shows the seller on the Summary, between what is ordered and the consents', async () => {
    const shown = offer()
    api.offer.mockResolvedValue(
      offer({ seller: { ...shown.seller!, address: '1 Main St\n00-001 Warszawa' } }),
    )
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    const card = screen.getByRole('region', { name: 'Seller' })
    expect(within(card).getByText('Seller Ltd')).toBeDefined()
    const told = (term: string) => within(card).getByText(term).nextElementSibling
    // The card keeps the lines of the address as the convention wrote them.
    const address = told('Address')!
    expect(address.textContent).toBe('1 Main St\n00-001 Warszawa')
    expect(address.classList.contains('whitespace-pre-line')).toBe(true)
    expect(told('Register or tax number')?.textContent).toBe('KRS 0000000000')
    const email = within(card).getByRole('link', { name: 'shop@seller.test' })
    expect(email.getAttribute('href')).toBe('mailto:shop@seller.test')
    // Tall enough for a finger on a phone.
    expect(email.className).toContain('min-h-11')
    expect(
      within(card).getByText(
        'Your contract is with the seller, who runs the convention, not with OPOS.',
      ),
    ).toBeDefined()
    const regions = screen
      .getAllByRole('region')
      .map((region) => region.getAttribute('aria-label') ?? region.querySelector('h3')?.textContent)
    expect(regions.indexOf('Seller')).toBeGreaterThan(regions.indexOf('In your order'))
    expect(regions.indexOf('Seller')).toBeLessThan(regions.indexOf('Consents'))
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1.
  it('ends each step with the seller band', async () => {
    view()
    await stepHeading('Ticket holder')

    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Shop terms' })).toBeDefined()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R5 and R8.
  it('names no seller on the Summary or in the band while the shop has none to name', async () => {
    api.offer.mockResolvedValue(offer({ seller: null }))
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    expect(screen.getByRole('region', { name: 'Consents' })).toBeDefined()
    expect(screen.queryByRole('region', { name: 'Seller' })).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Seller' })).toBeNull()
  })

  it('offers each age band as a choice of its own, with the years it covers', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    const radios = within(group('Age band')).getAllByRole('radio')
    expect(radios.map((radio) => radio.closest('label')!.textContent)).toEqual([
      'Childunder 13',
      'Teen13 to 17',
      'Adult18 and over',
    ])
    // The one chosen stands out; choosing another moves the mark.
    expect(radios.map(checked)).toEqual([false, false, true])
    choose('Age band', /^Teen/)
    expect(within(group('Age band')).getAllByRole('radio').map(checked)).toEqual([
      false,
      true,
      false,
    ])
  })

  it('updates the total at once with a supporter price, an add-on and merchandise', async () => {
    view()
    await stepHeading('Ticket holder')
    press('Continue without an account')

    // The regular price, then each supporter price, as a choice of its own.
    expect(
      within(group('Price'))
        .getAllByRole('radio')
        .map((radio) => [radio.closest('label')!.textContent, checked(radio)]),
    ).toEqual([
      [expect.stringMatching(/120[.,]00.*Regular price$/), true],
      [expect.stringMatching(/200[.,]00.*Supporter price$/), false],
    ])
    choose('Price', /200[.,]00/)
    expect(screen.getByText(/Total: .*200[.,]00/)).toBeDefined()
    choose('Price', /120[.,]00/)
    type(/name or nickname/, 'Ada')
    choose('Age band', ADULT)
    type('Email address', 'ada@example.test')
    type('Repeat the email address', 'ada@example.test')
    type('City you travel from', 'Poznań')
    press('Next')
    await stepHeading('Add-ons')

    // A headcount-only add-on says no place is reserved; a limited one, how many are left.
    expect(screen.getByText(/no place is reserved/)).toBeDefined()
    expect(screen.getByText(/3 places left\./)).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Painting workshop/ }))
    expect(screen.getByText(/Total: .*160[.,]00/)).toBeDefined()

    press('Next')
    await stepHeading('Merch')
    const pin = within(screen.getByRole('heading', { name: 'Enamel pin' }).closest('li')!)
    fireEvent.change(pin.getByLabelText('Quantity of Enamel pin'), { target: { value: '2' } })
    fireEvent.click(pin.getByRole('button', { name: 'Add to the order' }))
    expect(screen.getByText(/Total: .*190[.,]00/)).toBeDefined()
    expect(pin.getByText('2 × Enamel pin')).toBeDefined()
  })

  it('offers the variants that exist, the unavailable one not selectable, and needs one chosen', async () => {
    saveDraft('convention-a', '2027', kept({ step: 'merch' }))
    view()
    await stepHeading('Merch')
    const shirt = within(screen.getByRole('heading', { name: 'T-shirt' }).closest('li')!)

    fireEvent.click(shirt.getByRole('button', { name: 'Add to the order' }))
    expect(shirt.getByText('Choose one.')).toBeDefined()
    const sizes = within(shirt.getByRole('radiogroup', { name: 'Size' }))
    expect(
      sizes.getByRole('radio', { name: 'L (unavailable)' }).getAttribute('aria-disabled'),
    ).toBe('true')

    fireEvent.click(sizes.getByRole('radio', { name: 'M' }))
    fireEvent.click(shirt.getByRole('button', { name: 'Add to the order' }))
    expect(shirt.getByText('1 × T-shirt (M)')).toBeDefined()
    fireEvent.click(shirt.getByRole('button', { name: 'Remove T-shirt (M)' }))
    expect(shirt.queryByText('1 × T-shirt (M)')).toBeNull()
  })

  // Back keeps everything entered on later steps; a reload resumes on the same step.
  it('keeps the checkout in the tab: a reload resumes on the same step with the same data', async () => {
    view()
    await stepHeading('Ticket holder')
    await fillHolder()
    fireEvent.click(screen.getByRole('checkbox', { name: /Sleeping room/ }))

    cleanup()
    view()

    expect(await stepHeading('Add-ons')).toBeDefined()
    expect(
      screen.getByRole('checkbox', { name: /Sleeping room/ }).getAttribute('aria-checked'),
    ).toBe('true')
    press('Back')
    expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe('Ada')
    expect(loadDraft('convention-a', '2027')).toMatchObject({ holderName: 'Ada', step: 'holder' })
  })

  it('places the order with the total the buyer saw and sends the buyer to the provider', async () => {
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    expect(screen.getByText('ada@example.test')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Order and pay' })).toBeDefined()
    // Nothing is placed without the required consents: the missing ones are marked.
    press('Order and pay')
    expect(screen.getAllByText('Accept this to place the order.')).toHaveLength(2)
    expect(api.place).not.toHaveBeenCalled()

    // "Select all required" ticks the edition's required consents, never an optional one, and
    // the provider's own only when its module allows it.
    press('Select all required')
    expect(screen.getByRole('checkbox', { name: /shop terms/ }).getAttribute('aria-checked')).toBe(
      'true',
    )
    expect(screen.getByRole('checkbox', { name: /news/ }).getAttribute('aria-checked')).toBe(
      'false',
    )
    const provider = screen.getByRole('checkbox', { name: /terms of the provider/ })
    expect(provider.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(provider)
    press('Order and pay')

    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://provider.test/pay/1'))
    const [at, body, signedIn] = api.place.mock.calls[0] as [object, object, boolean]
    expect(at).toEqual({ slug: 'convention-a', editionSlug: '2027', editionId: 'edition-1' })
    expect(signedIn).toBe(false)
    expect(body).toMatchObject({
      cart: { ticket: { ticketTypeId: ids.standard } },
      holderName: 'Ada',
      email: 'ada@example.test',
      // The consent with the version of the terms that was on the page.
      consents: [{ consentId: ids.terms, documentVersionId: ids.termsVersion }],
      providerConsentAccepted: true,
      expectedTotalMinor: 12000,
      // The challenge the API issued, solved in the browser before the order is sent.
      botCheckToken: 'solved-1',
    })
    expect(api.start).toHaveBeenCalledWith(at, 'order-1', 'token-1', false)
    // The order is placed: the checkout is forgotten, and its result page opens with the token.
    expect(loadDraft('convention-a', '2027')).toBeNull()
    expect(window.sessionStorage.getItem('opos-order-result:order-1')).toBe('token-1')
  })

  // The provider's page takes a moment to open, and the checkout is still on the screen
  // meanwhile: its order is placed, and another press places no second one.
  it('places no second order while the browser leaves for the provider', async () => {
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    // The placing has ended; only the page that leaves is awaited.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    const order = screen.getByRole<HTMLButtonElement>('button', { name: 'Order and pay' })
    fireEvent.submit(order.form!)
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(api.place).toHaveBeenCalledTimes(1)
    expect(api.leave).toHaveBeenCalledTimes(1)
    expect(order.disabled).toBe(true)
  })

  // The answer to a placed order may never arrive: the buyer is told of a failure and presses
  // again. The checkout is sent with the key it was sent with before, by which the shop finds
  // the order it placed and places no second one.
  it('sends the same placement key when the buyer tries again after a failure', async () => {
    const lost = new TypeError('Failed to fetch')
    api.place.mockRejectedValueOnce(lost)
    const begun = kept({ step: 'summary', consents: [termsAccepted], providerConsent: true })
    saveDraft('convention-a', '2027', begun)
    view()
    await stepHeading('Summary')

    press('Order and pay')
    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(lost))
    // Another step and back is the same checkout.
    press('Back')
    await stepHeading('Merch')
    press('Next')
    await stepHeading('Summary')
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())

    expect(begun.placementKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(sentKeys()).toEqual([begun.placementKey, begun.placementKey])
  })

  // The key stands for what the checkout orders. Changed after a try whose answer never came, it
  // is an order the shop has not placed: answered with the one placed before, the buyer would
  // pay for what the Summary no longer shows.
  it('sends another placement key once the buyer changed the checkout after a failure', async () => {
    const lost = new TypeError('Failed to fetch')
    api.place.mockRejectedValueOnce(lost)
    const begun = kept({ step: 'summary', consents: [termsAccepted], providerConsent: true })
    saveDraft('convention-a', '2027', begun)
    view()
    await stepHeading('Summary')

    press('Order and pay')
    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(lost))
    fireEvent.click(screen.getByRole('checkbox', { name: /news/ }))
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())

    const [first, second] = sentKeys()
    expect(first).toBe(begun.placementKey)
    expect(second).toMatch(/^[0-9a-f-]{36}$/)
    expect(second).not.toBe(first)
    expect(api.place.mock.calls[1]?.[1]).toMatchObject({
      consents: [termsAccepted, { consentId: ids.news, documentVersionId: null }],
    })
  })

  // A tab the buyer duplicated holds the same checkout with the same key. Taken up there for
  // another ticket type, it is another order.
  it('draws another placement key for a kept checkout begun again with another ticket type', async () => {
    const begun = kept({ step: 'summary', consents: [termsAccepted], providerConsent: true })
    saveDraft('convention-a', '2027', begun)

    view(`?ticketType=${ids.supporter}`)
    await stepHeading('Ticket holder')

    const held = loadDraft('convention-a', '2027')
    expect(held).toMatchObject({ ticketTypeId: ids.supporter, holderName: 'Ada' })
    expect(held?.placementKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(held?.placementKey).not.toBe(begun.placementKey)
  })

  // A key the shop refuses answers no try of this checkout any more, as when the order it placed
  // has expired since. The key is nothing the buyer entered or can correct: the checkout is sent
  // once more with a new one, and the buyer is told nothing of it.
  it('sends the checkout once more by itself, with another key, once the shop refuses its key', async () => {
    api.place.mockRejectedValueOnce(keyRefused())
    const begun = kept({ step: 'summary', consents: [termsAccepted], providerConsent: true })
    saveDraft('convention-a', '2027', begun)
    view()
    await stepHeading('Summary')

    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://provider.test/pay/1'))

    expect(api.place).toHaveBeenCalledTimes(2)
    const [first, second] = sentKeys()
    expect(first).toBe(begun.placementKey)
    expect(second).toMatch(/^[0-9a-f-]{36}$/)
    expect(second).not.toBe(first)
    // The same order, as the Summary shows it, with a bot check of its own: a solution is spent
    // by the try it was sent with.
    const [sent, again] = api.place.mock.calls.map((call) => ({
      ...(call[1] as object),
      placementKey: null,
      botCheckToken: null,
    }))
    expect(again).toEqual(sent)
    expect(
      api.place.mock.calls.map((call) => (call[1] as { botCheckToken: string }).botCheckToken),
    ).toEqual(['solved-1', 'solved-2'])
    expect(api.notify).not.toHaveBeenCalled()
    // The order is placed: the checkout is forgotten, with the key it was placed with.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(loadDraft('convention-a', '2027')).toBeNull()
  })

  // The second try is a try like any other: its answer may never arrive too. The checkout keeps
  // the key it was sent with, so the buyer's next try is answered with the order it placed.
  it('keeps the button off during the second try, and the key it was sent with after it', async () => {
    const lost = new TypeError('Failed to fetch')
    let lose = () => {}
    api.place.mockRejectedValueOnce(keyRefused())
    api.place.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          lose = () => reject(lost)
        }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')
    const order = screen.getByRole<HTMLButtonElement>('button', { name: 'Order and pay' })

    press('Order and pay')
    await waitFor(() => expect(api.place).toHaveBeenCalledTimes(2))
    expect(order.disabled).toBe(true)
    expect(api.notify).not.toHaveBeenCalled()
    await waitFor(() => expect(loadDraft('convention-a', '2027')?.placementKey).toBe(sentKeys()[1]))

    lose()
    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(lost))
    expect(api.notify).toHaveBeenCalledTimes(1)
    expect(order.disabled).toBe(false)
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())

    expect(api.place).toHaveBeenCalledTimes(3)
    expect(sentKeys()[2]).toBe(sentKeys()[1])
  })

  // Once more, never on and on: a second refusal of the key is told in words the buyer can act
  // on, not as data they entered wrong.
  it('tells the buyer the order could not be placed once the shop refuses the second key too', async () => {
    api.place.mockRejectedValueOnce(keyRefused()).mockRejectedValueOnce(keyRefused())
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')
    const told = 'We could not place the order. Check the summary and try again.'

    press('Order and pay')
    expect((await screen.findByText(told)).getAttribute('role')).toBe('alert')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(api.place).toHaveBeenCalledTimes(2)
    expect(api.notify).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Summary', level: 2 })).toBeDefined()
    const order = screen.getByRole<HTMLButtonElement>('button', { name: 'Order and pay' })
    expect(order.disabled).toBe(false)

    // The buyer's own next try is sent with a key the shop has not refused.
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    expect(screen.queryByText(told)).toBeNull()
    expect(api.place).toHaveBeenCalledTimes(3)
    expect(new Set(sentKeys()).size).toBe(3)
  })

  // Back from the provider's page, a browser may show the checkout again out of its memory, as
  // it was left: its order is placed and its button stays off, so the order's result takes over.
  it('opens the result of the placed order once the browser brings the page back', async () => {
    const shown = (persisted: boolean) =>
      act(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
      })
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    // A checkout brought back with no order placed goes on where it was.
    shown(true)
    expect(screen.getByRole('button', { name: 'Order and pay' })).toBeDefined()

    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    // A page shown as it loads was not brought back.
    shown(false)
    expect(screen.queryByText('The result')).toBeNull()

    shown(true)
    expect(await screen.findByText('The result')).toBeDefined()
  })

  // docs/specs/0008-discount-codes.md, K1: a valid code appears as a line of its own, and the
  // total updates. The API alone knows a code's terms, so the Summary asks it for the price.
  it('takes a discount code at the Summary: its line, the new total, and the order placed with both', async () => {
    api.quote.mockResolvedValue({
      currency: 'PLN',
      freeTicket: false,
      lines: [
        {
          kind: 'ticket',
          ticketTypeId: ids.standard,
          name: 'Standard',
          variant: [],
          quantity: 1,
          unitAmountMinor: 12000,
          amountMinor: 12000,
        },
        {
          kind: 'discount',
          name: 'early10',
          variant: [],
          quantity: 1,
          unitAmountMinor: -1200,
          amountMinor: -1200,
        },
      ],
      totalMinor: 10800,
    })
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    type('Discount code', ' EARLY10 ')
    press('Apply the code')

    expect(await screen.findByRole('rowheader', { name: 'Discount code EARLY10' })).toBeDefined()
    expect(api.quote).toHaveBeenCalledWith(
      { ticket: { ticketTypeId: ids.standard }, addOnIds: [], items: [] },
      'EARLY10',
    )
    const total = screen.getByRole('rowheader', { name: 'Total due' }).closest('tr')!
    expect(within(total).getByText(/108[.,]00/)).toBeDefined()
    press('Select all required')
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of the provider/ }))
    press('Order and pay')

    await waitFor(() => expect(api.place).toHaveBeenCalled())
    expect(api.place.mock.calls[0]![1]).toMatchObject({
      discountCode: 'EARLY10',
      expectedTotalMinor: 10800,
    })
  })

  // K4: the buyer is told only that the code cannot be used for this order.
  it('says one thing of a code that cannot be used, and places the order without it', async () => {
    api.quote.mockRejectedValue(new ORPCError('discount-code.refused', { status: 409 }))
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')

    type('Discount code', 'nobody-knows')
    press('Apply the code')

    expect(await screen.findByText('This code cannot be used for this order.')).toBeDefined()
    expect(screen.queryByRole('rowheader', { name: /Discount code/ })).toBeNull()
    press('Select all required')
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of the provider/ }))
    press('Order and pay')

    await waitFor(() => expect(api.place).toHaveBeenCalled())
    const body = api.place.mock.calls[0]![1] as Record<string, unknown>
    expect(body).toMatchObject({ expectedTotalMinor: 12000 })
    expect(body).not.toHaveProperty('discountCode')
  })

  it('offers no field for a code while no code could lower an order, and keeps one entered before', async () => {
    api.offer.mockResolvedValue(offer({ discountCodesUsable: false }))
    saveDraft('convention-a', '2027', kept({ step: 'summary' }))
    view()
    await stepHeading('Summary')
    expect(screen.queryByLabelText('Discount code')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Apply the code' })).toBeNull()

    // A code the buyer entered before is still said to be refused, and can be changed.
    cleanup()
    api.quote.mockRejectedValue(new ORPCError('discount-code.refused', { status: 409 }))
    saveDraft('convention-a', '2027', kept({ step: 'summary', discountCode: 'LAST-USE' }))
    view()
    await stepHeading('Summary')
    expect(await screen.findByText('This code cannot be used for this order.')).toBeDefined()
    expect(screen.getByLabelText('Discount code')).toBeDefined()
  })

  it('lets the buyer remove a code that was applied', async () => {
    api.quote.mockResolvedValue({ currency: 'PLN', lines: [], totalMinor: 10800 })
    saveDraft('convention-a', '2027', kept({ step: 'summary', discountCode: 'EARLY10' }))
    view()
    await stepHeading('Summary')
    await screen.findByText(/Code EARLY10 is applied/)

    press('Remove the code')

    await waitFor(() => expect(screen.queryByText(/Code EARLY10 is applied/)).toBeNull())
    expect(loadDraft('convention-a', '2027')).toMatchObject({ discountCode: '' })
  })

  // An order is never placed at a price the buyer did not see: not while the code is priced.
  it('places nothing while the shop still prices the code', async () => {
    let answer: (quote: object) => void = () => undefined
    api.quote.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        discountCode: 'EARLY10',
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')

    const order = screen.getByRole<HTMLButtonElement>('button', { name: 'Order and pay' })
    expect(order.disabled).toBe(true)
    fireEvent.submit(order.form!)
    expect(api.place).not.toHaveBeenCalled()

    answer({ currency: 'PLN', lines: [], totalMinor: 10800 })
    await screen.findByText(/Code EARLY10 is applied/)
    expect(order.disabled).toBe(false)
  })

  // K7: used up after the buyer entered it, the order is not placed, and the code is marked.
  it('keeps the buyer at the Summary with the code marked when it was used up meanwhile', async () => {
    api.quote.mockResolvedValueOnce({ currency: 'PLN', lines: [], totalMinor: 10800 })
    api.quote.mockRejectedValue(new ORPCError('discount-code.refused', { status: 409 }))
    api.place.mockRejectedValue(
      new ORPCError('order.unavailable', { status: 409, data: { kind: 'discount-code' } }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        discountCode: 'LAST-USE',
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')
    await screen.findByText(/Code LAST-USE is applied/)

    press('Order and pay')

    expect(await screen.findByText('This code cannot be used for this order.')).toBeDefined()
    expect(await stepHeading('Summary')).toBeDefined()
  })

  it('asks a teen’s buyer to acknowledge the guardian consent before the order is placed', async () => {
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', ageBand: 'teen', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')
    expect(api.place).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: /guardian’s consent on paper/ }))
    press('Order and pay')

    await waitFor(() => expect(api.place).toHaveBeenCalled())
    expect(api.place.mock.calls[0]![1]).toMatchObject({ guardianConsentAcknowledged: true })
  })

  it('reads "Order" for an account’s total of zero and goes to the result with no payment step', async () => {
    useSession.setState({ status: 'ready', account: account as never })
    const free = offer()
    free.ticketTypes[0]!.priceMinor = 0
    free.ticketTypes[0]!.supporterPrices = []
    api.offer.mockResolvedValue(free)
    api.place.mockResolvedValue({
      orderId: 'order-1',
      number: 'ABCDEFGHJK',
      status: 'paid',
      totalMinor: 0,
      resultToken: 'token-1',
    })
    saveDraft('convention-a', '2027', kept({ step: 'summary', consents: [termsAccepted] }))
    view()
    await stepHeading('Summary')

    // No consent of the provider is asked where nothing is paid.
    expect(screen.queryByRole('checkbox', { name: /terms of the provider/ })).toBeNull()
    press('Order')

    expect(await screen.findByText('The result')).toBeDefined()
    expect(api.start).not.toHaveBeenCalled()
    expect(api.leave).not.toHaveBeenCalled()
  })

  // docs/PRODUCT.md, Checkout and orders: an order with nothing to pay is an account's alone.
  it('asks a visitor whose order comes to nothing to pay to sign in or create an account, and places nothing', async () => {
    const free = offer()
    free.ticketTypes[0]!.priceMinor = 0
    free.ticketTypes[0]!.supporterPrices = []
    api.offer.mockResolvedValue(free)
    saveDraft('convention-a', '2027', kept({ step: 'summary', consents: [termsAccepted] }))
    view()
    await stepHeading('Summary')

    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    // Announced as it appears, as when a discount code brings the total to zero, with why. On a
    // phone it ends the summary, right above the bar that holds the sign-in.
    const order = screen.getByRole('complementary', { name: 'Your order' })
    const told = accountNeeded()
    expect(told.textContent).toBe(ACCOUNT_NEEDED)
    expect(order.contains(told)).toBe(false)
    // Back to this checkout, which the tab keeps for the account the buyer signs in to. The
    // sign-in stands in the place of the order.
    const back = encodeURIComponent(`${shop}/checkout?ticketType=${ids.standard}`)
    expect(within(order).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      `/login?redirect=${back}`,
    )
    const create = screen.getByRole('link', { name: 'Create an account' })
    expect(create.getAttribute('href')).toBe(`/register?redirect=${back}`)
    expectOutlined(create)
    expect(told.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Sent as the Summary is sent otherwise, the checkout places nothing either: a placing would
    // have called the shop once the queue ran.
    fireEvent.submit(create.closest('form')!)
    await act(() => new Promise((ran) => setTimeout(ran, 0)))
    expect(api.place).not.toHaveBeenCalled()
  })

  it('tells a visitor on a wide screen why right above the sign-in, in the card of the order', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const free = offer()
    free.ticketTypes[0]!.priceMinor = 0
    free.ticketTypes[0]!.supporterPrices = []
    api.offer.mockResolvedValue(free)
    saveDraft('convention-a', '2027', kept({ step: 'summary', consents: [termsAccepted] }))
    view()
    await stepHeading('Summary')

    // Read once, where the order is placed: the reason, then the sign-in and the new account.
    const order = screen.getByRole('complementary', { name: 'Your order' })
    const told = accountNeeded()
    expect(told.textContent).toBe(ACCOUNT_NEEDED)
    expect(order.contains(told)).toBe(true)
    const signIn = within(order).getByRole('link', { name: 'Sign in' })
    const create = within(order).getByRole('link', { name: 'Create an account' })
    expect(told.compareDocumentPosition(signIn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(signIn.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Create an account' })).toHaveLength(1)
    expectOutlined(create)
  })

  it('asks a visitor to sign in once a discount code brings the total to zero', async () => {
    const user = userEvent.setup()
    api.quote.mockResolvedValue({
      freeTicket: true,
      currency: 'PLN',
      lines: [
        {
          kind: 'ticket',
          ticketTypeId: ids.standard,
          name: 'Standard',
          variant: [],
          quantity: 1,
          unitAmountMinor: 12000,
          amountMinor: 12000,
        },
        {
          kind: 'discount',
          name: 'guest100',
          variant: [],
          quantity: 1,
          unitAmountMinor: -12000,
          amountMinor: -12000,
        },
      ],
      totalMinor: 0,
    })
    saveDraft('convention-a', '2027', kept({ step: 'summary', consents: [termsAccepted] }))
    view()
    await stepHeading('Summary')
    expect(screen.getByRole('button', { name: 'Order and pay' })).toBeDefined()

    await user.type(screen.getByLabelText('Discount code'), 'GUEST100')
    await user.click(screen.getByRole('button', { name: 'Apply the code' }))

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeDefined()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    expect(api.place).not.toHaveBeenCalled()
  })

  // docs/PRODUCT.md, Checkout and orders: a free ticket is an account's alone, also with
  // merchandise left to pay beside it.
  it('asks a visitor to sign in once a discount code takes the ticket whole off, merchandise left to pay', async () => {
    const user = userEvent.setup()
    api.quote.mockResolvedValue({
      currency: 'PLN',
      freeTicket: true,
      lines: [
        {
          kind: 'ticket',
          ticketTypeId: ids.standard,
          name: 'Standard',
          variant: [],
          quantity: 1,
          unitAmountMinor: 12000,
          amountMinor: 12000,
        },
        {
          kind: 'merchandise',
          merchandiseItemId: ids.pin,
          variantId: ids.pinVariant,
          name: 'Pin',
          variant: [],
          quantity: 1,
          unitAmountMinor: 1500,
          amountMinor: 1500,
        },
        {
          kind: 'discount',
          name: 'guest100',
          variant: [],
          quantity: 1,
          unitAmountMinor: -12000,
          amountMinor: -12000,
        },
      ],
      totalMinor: 1500,
    })
    const draft = kept({
      step: 'summary',
      consents: [termsAccepted],
      items: [{ variantId: ids.pinVariant, quantity: 1 }],
    })
    saveDraft('convention-a', '2027', draft)
    view()
    await stepHeading('Summary')

    await user.type(screen.getByLabelText('Discount code'), 'GUEST100')
    await user.click(screen.getByRole('button', { name: 'Apply the code' }))

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeDefined()
    expect(accountNeeded().textContent).toBe(ACCOUNT_NEEDED)
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    expect(api.place).not.toHaveBeenCalled()
  })

  it('tells a visitor whose merchandise alone a code brings to nothing that a free order needs an account', async () => {
    const user = userEvent.setup()
    api.quote.mockResolvedValue({
      currency: 'PLN',
      freeTicket: false,
      lines: [
        {
          kind: 'merchandise',
          merchandiseItemId: ids.pin,
          variantId: ids.pinVariant,
          name: 'Pin',
          variant: [],
          quantity: 1,
          unitAmountMinor: 1500,
          amountMinor: 1500,
        },
        {
          kind: 'discount',
          name: 'pin100',
          variant: [],
          quantity: 1,
          unitAmountMinor: -1500,
          amountMinor: -1500,
        },
      ],
      totalMinor: 0,
    })
    const alone = kept({
      ticketTypeId: null,
      ageBand: null,
      answers: {},
      items: [{ variantId: ids.pinVariant, quantity: 1 }],
      step: 'summary',
      consents: [termsAccepted],
    })
    saveDraft('convention-a', '2027', alone)
    view('?ticketType=none')
    await stepHeading('Summary')

    await user.type(screen.getByLabelText('Discount code'), 'PIN100')
    await user.click(screen.getByRole('button', { name: 'Apply the code' }))

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeDefined()
    expect(accountNeeded().textContent).toBe(FREE_ORDER_ACCOUNT_NEEDED)
  })

  it('returns the buyer to the step of what ran out, with it marked', async () => {
    api.place.mockRejectedValue(
      new ORPCError('order.unavailable', {
        status: 409,
        data: { kind: 'add-on', id: ids.workshop },
      }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        addOnIds: [ids.workshop],
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')

    expect(await stepHeading('Add-ons')).toBeDefined()
    expect(screen.getByText('It ran out while you were ordering.')).toBeDefined()
    expect(api.leave).not.toHaveBeenCalled()
  })

  // O5 for the ticket type itself: nothing is placed, and the checkout says what ran out and
  // where another one is picked, instead of an empty order nothing can be done with.
  it('says that the ticket type is not on sale once it ran out, and offers no order to place', async () => {
    api.place.mockRejectedValue(
      new ORPCError('order.unavailable', {
        status: 409,
        data: { kind: 'ticket-type', id: ids.standard },
      }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')
    const gone = offer()
    gone.ticketTypes[0]!.state = 'sold-out'
    api.offer.mockResolvedValue(gone)

    press('Order and pay')

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/This ticket type is not on sale now\./)
    expect(
      within(alert)
        .getByRole('link', { name: 'Choose another one in the shop.' })
        .getAttribute('href'),
    ).toBe(shop)
    // No total of nothing, and no button that would place it.
    expect(screen.queryByRole('rowheader', { name: 'Total due' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Summary', level: 2 })).toBeDefined()
  })

  it('tells at the Summary that something chosen ran out, and marks it on its step', async () => {
    const out = offer()
    out.addOns[0]!.soldOut = true
    api.offer.mockResolvedValue(out)
    saveDraft('convention-a', '2027', kept({ step: 'summary', addOnIds: [ids.workshop] }))
    view()
    await stepHeading('Summary')

    expect(screen.getByRole('alert').textContent).toMatch(
      /Something you chose is no longer available\./,
    )
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    press('Back')
    await stepHeading('Merch')
    press('Back')
    await stepHeading('Add-ons')
    expect(screen.getByText('It ran out while you were ordering.')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Painting workshop/ }))
    expect(screen.queryByText('It ran out while you were ordering.')).toBeNull()
    expect(screen.getByText(/Total: .*120[.,]00/)).toBeDefined()
  })

  // What a cart may hold at the prices an org may set comes to more than one order may. Nothing
  // of it ran out: the Summary says what is wrong, and the buyer takes something out.
  it('says at the Summary that the order comes to more than one order can, and offers none to place', async () => {
    const dear = offer()
    dear.addOns[0]!.amountMinor = MAX_ORDER_TOTAL_MINOR
    api.offer.mockResolvedValue(dear)
    saveDraft('convention-a', '2027', kept({ step: 'summary', addOnIds: [ids.workshop] }))
    view()
    await stepHeading('Summary')

    expect(screen.getByRole('alert').textContent).toMatch(
      /This order comes to more than one order can\. Remove something from it/,
    )
    expect(screen.queryByText(/no longer available/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    press('Back')
    await stepHeading('Merch')
    press('Back')
    await stepHeading('Add-ons')
    // Nothing ran out, so nothing is marked as if it had.
    expect(screen.queryByText('It ran out while you were ordering.')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Painting workshop/ }))
    expect(screen.getByText(/Total: .*120[.,]00/)).toBeDefined()
  })

  // docs/specs/0032-stripe.md, G5: the provider takes no payment below its lowest charge. The
  // Summary stays, for the buyer to see the total and change the discount code.
  it('says at the Summary that the order comes to less than the provider can take, and offers none to place', async () => {
    const cheap = offer()
    cheap.provider = { ...cheap.provider!, minTotalMinor: 1_000_000 }
    api.offer.mockResolvedValue(cheap)
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    expect(screen.getByRole('alert').textContent).toMatch(
      /This order comes to less than the payment provider can take\. Add something to it\./,
    )
    const ordered = screen.getByRole('region', { name: 'In your order' })
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    // Enter in a field of the Summary sends its form all the same. A placement would reach the
    // shop only after the mutation's queued work, which the check waits for.
    await act(async () => {
      fireEvent.submit(ordered.closest('form')!)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(api.place).not.toHaveBeenCalled()
  })

  // The tab keeps a checkout for days, and the shop changes meanwhile: what it no longer
  // offers is on no step, so the buyer could not take it out.
  it('takes out of a kept checkout what the shop no longer offers, and says so', async () => {
    const changed = offer({ addOns: offer().addOns.filter((addOn) => addOn.id !== ids.workshop) })
    changed.ticketTypes[0]!.addOnIds = [ids.room]
    api.offer.mockResolvedValue(changed)
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        addOnIds: [ids.workshop, ids.room],
        consents: [{ consentId: 'gone', documentVersionId: null }],
      }),
    )
    view()
    await stepHeading('Summary')

    expect(screen.getByText(/no longer offers something you had chosen/)).toBeDefined()
    expect(screen.getByText(/Total: .*120[.,]00/)).toBeDefined()
    expect(screen.getByRole('button', { name: 'Order and pay' })).toBeDefined()
    expect(loadDraft('convention-a', '2027')).toMatchObject({
      addOnIds: [ids.room],
      consents: [],
    })
  })

  it('takes out what the shop stopped offering while the buyer was ordering', async () => {
    api.place.mockRejectedValueOnce(
      new ORPCError('order.unavailable', {
        status: 409,
        data: { kind: 'add-on', id: ids.workshop },
      }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        addOnIds: [ids.workshop],
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')
    expect(screen.getByText(/Total: .*160[.,]00/)).toBeDefined()
    const changed = offer({ addOns: offer().addOns.filter((addOn) => addOn.id !== ids.workshop) })
    changed.ticketTypes[0]!.addOnIds = [ids.room]
    api.offer.mockResolvedValue(changed)

    press('Order and pay')

    expect(await screen.findByText(/no longer offers something you had chosen/)).toBeDefined()
    expect(screen.getByText(/Total: .*120[.,]00/)).toBeDefined()
    expect(loadDraft('convention-a', '2027')).toMatchObject({ addOnIds: [] })
  })

  // A total never changes silently: the buyer is shown the new one and confirms it.
  it('shows a new total and places nothing until the buyer confirms it', async () => {
    api.place.mockRejectedValueOnce(
      new ORPCError('order.total-changed', { status: 409, data: { totalMinor: 15000 } }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')
    const raised = offer()
    raised.ticketTypes[0]!.priceMinor = 15000
    api.offer.mockResolvedValue(raised)

    press('Order and pay')

    expect(await screen.findByText(/changed to .*150[.,]00/)).toBeDefined()
    expect(api.leave).not.toHaveBeenCalled()
    await screen.findByText(/Total: .*150[.,]00/)
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    expect(api.place.mock.calls[1]![1]).toMatchObject({ expectedTotalMinor: 15000 })
  })

  // With a discount code the total is the shop's own price of the cart: it is asked again, or
  // the buyer would confirm the old one for ever.
  it('asks the shop for the price with the code again when the total changed', async () => {
    api.quote.mockResolvedValueOnce({ currency: 'PLN', lines: [], totalMinor: 10800 })
    api.quote.mockResolvedValue({ currency: 'PLN', lines: [], totalMinor: 13500 })
    api.place.mockRejectedValueOnce(
      new ORPCError('order.total-changed', { status: 409, data: { totalMinor: 13500 } }),
    )
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        discountCode: 'EARLY10',
        consents: [termsAccepted],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')
    await screen.findByText(/Code EARLY10 is applied/)
    const due = () => screen.getByRole('rowheader', { name: 'Total due' }).closest('tr')!
    expect(within(due()).getByText(/108[.,]00/)).toBeDefined()

    press('Order and pay')

    expect(await screen.findByText(/changed to .*135[.,]00/)).toBeDefined()
    await waitFor(() => expect(within(due()).getByText(/135[.,]00/)).toBeDefined())
    expect(api.leave).not.toHaveBeenCalled()
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    expect(api.place.mock.calls[1]![1]).toMatchObject({
      discountCode: 'EARLY10',
      expectedTotalMinor: 13500,
    })
  })

  // An order attests a consent as its buyer saw it: with a new version of its document
  // published meanwhile nothing is placed, and the buyer reads and accepts the consent again.
  it('unticks a consent whose document changed while the buyer was ordering, and says so', async () => {
    const refused = new ORPCError('order.consent-changed', {
      status: 409,
      data: { consent: ids.terms },
    })
    api.place.mockRejectedValueOnce(refused)
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')
    const terms = () => screen.getByRole('checkbox', { name: /shop terms/ })
    expect(terms().getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText(/document has changed/)).toBeNull()
    const newVersion = '00000000-0000-4000-8000-000000000099'
    const republished = offer()
    republished.consents[0]!.documentVersionId = newVersion
    api.offer.mockResolvedValue(republished)

    press('Order and pay')

    // Still on the step the consent is accepted on, with the consent to accept again.
    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(refused))
    await waitFor(() => expect(terms().getAttribute('aria-checked')).toBe('false'))
    expect(screen.getByRole('heading', { name: 'Summary', level: 2 })).toBeDefined()
    expect(screen.getByText(/document has changed/)).toBeDefined()
    expect(api.leave).not.toHaveBeenCalled()
    expect(loadDraft('convention-a', '2027')).toMatchObject({ consents: [] })
    // The link opens the version in force now.
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Read the document' }).getAttribute('href'),
      ).toContain(newVersion),
    )

    fireEvent.click(terms())
    expect(screen.queryByText(/document has changed/)).toBeNull()
    press('Order and pay')

    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    expect(api.place.mock.calls[1]![1]).toMatchObject({
      consents: [{ consentId: ids.terms, documentVersionId: newVersion }],
    })
  })

  // The tab keeps a checkout for days: a consent accepted with a version that is no longer the
  // newest is one the buyer has not seen.
  it('opens a kept checkout with a consent unticked once its document changed, and says so', async () => {
    saveDraft(
      'convention-a',
      '2027',
      kept({
        step: 'summary',
        consents: [
          { consentId: ids.terms, documentVersionId: '00000000-0000-4000-8000-000000000098' },
          { consentId: ids.news, documentVersionId: null },
        ],
        providerConsent: true,
      }),
    )
    view()
    await stepHeading('Summary')

    expect(screen.getByRole('checkbox', { name: /shop terms/ }).getAttribute('aria-checked')).toBe(
      'false',
    )
    expect(screen.getByRole('checkbox', { name: /news/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(/document has changed/)).toBeDefined()
    press('Order and pay')
    expect(api.place).not.toHaveBeenCalled()
  })

  it('says so when the bot check failed, and lets the buyer try again', async () => {
    const failed = new ORPCError('bot-check.failed', { status: 403 })
    api.place.mockRejectedValueOnce(failed)
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')

    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(failed))
    expect(screen.getByRole('heading', { name: 'Summary', level: 2 })).toBeDefined()
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
    // The second try solves a challenge of its own.
    expect(api.place.mock.calls[1]?.[1]).toMatchObject({ botCheckToken: 'solved-2' })
  })

  // The bot check takes a moment before the order is sent, and the session is the browser's: an
  // account that signs in meanwhile, in another tab, gets no order of the cart the first began.
  it('places no order once another account signed in while the bot check was solved', async () => {
    useSession.setState({ status: 'ready', account: account as never })
    api.botCheck.mockImplementationOnce(() => {
      useSession.setState({ status: 'ready', account: { ...account, id: 'account-2' } as never })
      return Promise.resolve('solved-1')
    })
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true, asVisitor: false }),
      'account-1',
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')

    await waitFor(() => expect(api.notify).toHaveBeenCalled())
    expect(api.place).not.toHaveBeenCalled()
  })

  it('places nothing when no challenge of the bot check could be had, and lets the buyer try again', async () => {
    const lost = new Error('Failed to fetch')
    api.botCheck.mockRejectedValueOnce(lost)
    saveDraft(
      'convention-a',
      '2027',
      kept({ step: 'summary', consents: [termsAccepted], providerConsent: true }),
    )
    view()
    await stepHeading('Summary')

    press('Order and pay')

    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(lost))
    expect(api.place).not.toHaveBeenCalled()
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())
  })

  it('has three steps for an order of merchandise alone, and needs an item', async () => {
    view('?ticketType=none')

    expect(await stepHeading('Buyer')).toBeDefined()
    const steps = within(screen.getByRole('navigation', { name: 'Steps of the order' }))
    expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1. Buyer',
      '2. Merch',
      '3. Summary',
    ])
    press('Continue without an account')
    // Never an age band or a custom field.
    expect(screen.queryByRole('radiogroup', { name: 'Age band' })).toBeNull()
    expect(screen.queryByLabelText('City you travel from')).toBeNull()
    // The buyer's name may stay empty too.
    expect(screen.getByLabelText('Your name or nickname (optional)')).toBeDefined()
    type('Email address', 'ada@example.test')
    type('Repeat the email address', 'ada@example.test')
    press('Next')
    await stepHeading('Merch')

    press('Next')
    expect(await screen.findByText('Add at least one item to order.')).toBeDefined()
    const pin = within(screen.getByRole('heading', { name: 'Enamel pin' }).closest('li')!)
    fireEvent.click(pin.getByRole('button', { name: 'Add to the order' }))
    press('Next')
    expect(await stepHeading('Summary')).toBeDefined()
    expect(screen.getByText(/picked up at the convention/)).toBeDefined()
  })

  // An order of merchandise alone is its items: once the shop offers none of those chosen, the
  // Summary has no order to show, and asks for an item as the Merch step does.
  it('offers no order of merchandise alone to place once the shop took out all of it', async () => {
    api.offer.mockResolvedValue(offer({ items: offer().items.filter(({ id }) => id !== ids.pin) }))
    const alone = kept({
      ticketTypeId: null,
      ageBand: null,
      answers: {},
      items: [{ variantId: ids.pinVariant, quantity: 1 }],
      step: 'summary',
    })
    saveDraft('convention-a', '2027', alone)
    view('?ticketType=none')
    await stepHeading('Summary')

    expect(screen.getByText(/no longer offers something you had chosen/)).toBeDefined()
    expect(screen.getByRole('alert').textContent).toBe('Add at least one item to order.')
    expect(screen.queryByRole('rowheader', { name: 'Total due' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
    press('Back')
    expect(await stepHeading('Merch')).toBeDefined()

    // With no merchandise left to offer there is no step to go back to: the shop is the way.
    cleanup()
    api.offer.mockResolvedValue(offer({ items: [], merchOnly: false }))
    saveDraft('convention-a', '2027', alone)
    view('?ticketType=none')
    await stepHeading('Summary')

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toMatch(/Merchandise cannot be ordered without a ticket now\./)
    expect(
      within(alert).getByRole('link', { name: 'Choose a ticket type in the shop.' }),
    ).toBeDefined()
    expect(screen.queryByRole('rowheader', { name: 'Total due' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Order/ })).toBeNull()
  })

  // Picking another ticket type: the buyer says whether to keep the merchandise, and add-ons
  // the new one does not offer are removed, with a notice.
  it('asks what becomes of the merchandise when another ticket type is picked', async () => {
    const two = offer()
    two.ticketTypes[1]!.state = 'on-sale'
    api.offer.mockResolvedValue(two)
    saveDraft(
      'convention-a',
      '2027',
      kept({
        addOnIds: [ids.workshop, ids.room],
        items: [{ variantId: ids.pinVariant, quantity: 1 }],
      }),
    )
    view(`?ticketType=${ids.supporter}`)

    expect(await screen.findByText('Keep the merchandise you chose?')).toBeDefined()
    press('Keep the merchandise')

    expect(await stepHeading('Ticket holder')).toBeDefined()
    expect(screen.getByText(/it was removed: Painting workshop/)).toBeDefined()
    expect(loadDraft('convention-a', '2027')).toMatchObject({
      ticketTypeId: ids.supporter,
      addOnIds: [ids.room],
      holderName: 'Ada',
    })
  })

  it('goes back to the shop with nothing chosen, and when the shop is closed', async () => {
    view('')
    expect(await screen.findByText('The shop')).toBeDefined()

    cleanup()
    api.offer.mockResolvedValue(offer({ open: false, onSale: false }))
    view()
    expect(await screen.findByText('The shop')).toBeDefined()
  })
})

// docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S3-S4: the orgs of an edition walk
// the checkout of a shop not open yet, or of an edition not published yet, and order nothing.
describe('CheckoutPage before the shop is public', () => {
  const org = (isPublished = true) => ({
    id: 'edition-1',
    slug: '2027',
    name: 'Convention A 2027',
    isPublished,
    reads: { page: true, shop: true },
  })

  beforeEach(() => {
    useSession.setState({ status: 'ready', account: account as never })
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue(previewed({ open: false }))
    api.seen = { settled: true, edition: org() }
  })

  it('walks the steps to the Summary with the total, saying so, and places nothing', async () => {
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary', asVisitor: false }))
    view()

    await stepHeading('Summary')
    expect(screen.getAllByRole('status')[0]!.textContent).toBe(
      'The shop is not open yet. Only the organizers see its offer, and nothing can be ordered.',
    )
    expect(screen.getByText(/^Total: /).textContent).toMatch(/120[.,]00/)
    expect(screen.queryByRole('button', { name: 'Order and pay' })).toBeNull()
    expect(
      screen.getByText(
        'Buyers place their order here once the shop is open to them. Nothing can be ordered now.',
      ),
    ).toBeDefined()
    fireEvent.submit(
      screen
        .getByRole('heading', { name: 'Summary', level: 2 })
        .closest('div')!
        .querySelector('form')!,
    )
    expect(api.place).not.toHaveBeenCalled()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R5: the orgs see the seller as the
  // shop's buyers will, or are told its details are incomplete.
  it('shows the seller on the Summary and in the band, as buyers will see them', async () => {
    api.previewOffer.mockResolvedValue(previewed({ open: false }))
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary', asVisitor: false }))
    view()

    await stepHeading('Summary')
    expect(
      within(screen.getByRole('region', { name: 'Seller' })).getByText('Seller Ltd'),
    ).toBeDefined()
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
  })

  it('says in the band that the seller’s details are incomplete, and shows no card', async () => {
    api.previewOffer.mockResolvedValue(previewed({ open: false, seller: null }))
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary', asVisitor: false }))
    view()

    await stepHeading('Summary')
    expect(screen.queryByRole('region', { name: 'Seller' })).toBeNull()
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText(/^The seller’s details are incomplete\./)).toBeDefined()
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('is priced at the moment its address names, saying which', async () => {
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: '2027-03-01T00:00:00.000Z',
      moments: ['2026-12-10T12:00:00.000Z', '2027-03-01T00:00:00.000Z'],
    })
    view(`?ticketType=${ids.standard}&at=2027-03-01T00%3A00%3A00.000Z`)

    await stepHeading('Ticket holder')
    expect(api.previewOffer).toHaveBeenCalledWith('2027-03-01T00:00:00.000Z')
    expect(screen.getAllByRole('status')[0]!.textContent).toMatch(
      /The offer is shown as it stands on .*2027.*\.$/,
    )
  })

  it('leads back to the shop at the moment its address names', async () => {
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: '2027-03-01T00:00:00.000Z',
      moments: ['2026-12-10T12:00:00.000Z', '2027-03-01T00:00:00.000Z'],
    })
    view(`?ticketType=${ids.standard}&at=2027-03-01T00%3A00%3A00.000Z`)

    await stepHeading('Ticket holder')
    expect(screen.getByRole('link', { name: 'Back to the shop' }).getAttribute('href')).toBe(
      `${shop}?at=2027-03-01T00%3A00%3A00.000Z`,
    )
  })

  it('sends a ticket type the offer does not hold back to the shop at the same moment', async () => {
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: '2027-03-01T00:00:00.000Z',
      moments: ['2026-12-10T12:00:00.000Z', '2027-03-01T00:00:00.000Z'],
    })
    const ShopAt = () => (
      <p>{`The shop at ${new URLSearchParams(useLocation().search).get('at')}`}</p>
    )
    renderWithProviders(
      <Routes>
        <Route path="/:tenantSlug/:editionSlug/shop" element={<ShopAt />} />
        <Route path="/:tenantSlug/:editionSlug/shop/checkout" element={<CheckoutPage />} />
      </Routes>,
      { url: `${shop}/checkout?ticketType=unknown&at=2027-03-01T00%3A00%3A00.000Z` },
    )

    expect(await screen.findByText('The shop at 2027-03-01T00:00:00.000Z')).toBeDefined()
  })

  it('offers no discount code, and asks the shop for no price', async () => {
    api.previewOffer.mockResolvedValue(previewed({ open: false, discountCodesUsable: false }))
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary' }))
    view()

    await stepHeading('Summary')
    expect(screen.queryByLabelText(/discount code/i)).toBeNull()
    expect(api.quote).not.toHaveBeenCalled()
  })

  it("keeps its checkout apart from a buyer's", async () => {
    saveDraft('convention-a', '2027', kept({ step: 'merch', holderName: 'Buyer' }))
    view()

    await stepHeading('Ticket holder')
    expect(screen.getByLabelText<HTMLInputElement>(/name or nickname/).value).toBe('Jan Kowal')
    type('City you travel from', 'Poznań')
    press('Next')
    await stepHeading('Add-ons')
    expect(loadDraft('convention-a', '2027:preview', undefined, 'account-1')).toMatchObject({
      step: 'add-ons',
      holderName: 'Jan Kowal',
    })
    expect(loadDraft('convention-a', '2027')).toMatchObject({ holderName: 'Buyer' })
  })

  it("begins anew as a buyer's once the shop opens, keeping the preview apart", async () => {
    view()
    await stepHeading('Ticket holder')
    type('City you travel from', 'Gdańsk')
    press('Next')
    await stepHeading('Add-ons')

    api.offer.mockResolvedValue(offer())
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    await stepHeading('Ticket holder')
    expect(screen.getByLabelText<HTMLInputElement>('City you travel from').value).toBe('')
    expect(loadDraft('convention-a', '2027', undefined, 'account-1')).toMatchObject({
      step: 'holder',
    })
    expect(loadDraft('convention-a', '2027:preview', undefined, 'account-1')).toMatchObject({
      answers: { [ids.city]: 'Gdańsk' },
    })
  })

  it('walks the checkout of an edition not published yet, saying so', async () => {
    api.edition.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.offer.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.previewOffer.mockResolvedValue(previewed())
    api.seen = { settled: true, edition: org(false) }
    view()

    await stepHeading('Ticket holder')
    expect(screen.getByRole('status').textContent).toBe(
      'This edition is not published. Only its organizers see this page.',
    )
  })

  it('goes back to the shop for "Buy more", which adds to an order the shop sold', async () => {
    view(`?extends=order-1`)

    expect(await screen.findByText('The shop')).toBeDefined()
  })

  it('is no checkout for an account that sees no edition', async () => {
    api.seen = { settled: true, edition: undefined }
    view()

    expect(await screen.findByText('The shop')).toBeDefined()
    expect(api.previewOffer).not.toHaveBeenCalled()
  })
})

// docs/specs/0023-test-a-shop-with-a-test-account.md, O1: while the shop tests, its orgs order in
// it as buyers will, and each order is a test order, paid through the convention's test account.
describe('CheckoutPage of a shop in test mode', () => {
  const org = (isPublished = true) => ({
    id: 'edition-1',
    slug: '2027',
    name: 'Convention A 2027',
    isPublished,
    reads: { page: true, shop: true },
  })
  const notice =
    'The shop is in test mode. Only the organizers order in it, and each order is a test order: it is paid through the convention’s test account, which takes no money, it admits nobody, and it goes when the test ends.'

  beforeEach(() => {
    useSession.setState({ status: 'ready', account: account as never })
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue(previewed({ testing: true }, []))
    api.seen = { settled: true, edition: org() }
  })

  it('places a test order as the account and sends it to the test account, saying so', async () => {
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary', asVisitor: false }))
    view()
    await stepHeading('Summary')

    expect(screen.getAllByRole('status')[0]!.textContent).toBe(notice)
    press('Select all required')
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of the provider/ }))
    press('Order and pay')

    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://provider.test/pay/1'))
    const [at, , signedIn] = api.place.mock.calls[0] as [object, object, boolean]
    expect(at).toEqual({ slug: 'convention-a', editionSlug: '2027', editionId: 'edition-1' })
    expect(signedIn).toBe(true)
    expect(api.start).toHaveBeenCalledWith(at, 'order-1', 'token-1', true)
    // The test's checkout is over, and the tab forgets it.
    expect(loadDraft('convention-a', '2027:preview', undefined, 'account-1')).toBeNull()
  })

  it('prices a discount code as a test order', async () => {
    api.quote.mockRejectedValue(new ORPCError('discount.not-applicable', { status: 409 }))
    saveDraft('convention-a', '2027:preview', kept({ step: 'summary', asVisitor: false }))
    view()
    await stepHeading('Summary')

    type('Discount code', 'EARLY10')
    press('Apply the code')

    await waitFor(() =>
      expect(api.quote).toHaveBeenCalledWith(
        { ticket: { ticketTypeId: ids.standard }, addOnIds: [], items: [] },
        'EARLY10',
        'test',
      ),
    )
  })

  it('orders in an edition not published yet, saying both', async () => {
    api.edition.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.offer.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.seen = { settled: true, edition: org(false) }
    view()

    await stepHeading('Ticket holder')
    expect(screen.getByRole('status').textContent).toBe(
      `This edition is not published. Only its organizers see this page.${notice}`,
    )
  })
})

// docs/specs/0009-buyer-self-service.md, B1-B3 and B6: "Buy more" on a paid order of the account.
describe('CheckoutPage, adding to a paid order', () => {
  const paid = (changes: object = {}) => ({
    id: 'order-first',
    number: 'ABCDEFGHJK',
    status: 'paid',
    placedAt: '2027-05-01T10:00:00.000Z',
    holdEndsAt: null,
    payable: false,
    holderName: 'Ada Lovelace',
    edition: { id: 'edition-1', slug: '2027', name: 'Convention A 2027' },
    lines: [],
    totalMinor: 12000,
    currency: 'PLN',
    bought: { ticketTypeId: ids.standard, addOnIds: [ids.room], itemIds: [ids.pin] },
    qrCode: null,
    pickupInformation: null,
    ...changes,
  })
  const more = () => view('?extends=order-first')

  beforeEach(() => {
    useSession.setState({ status: 'ready', account: account as never })
    api.mine.mockResolvedValue([paid()])
  })

  it('asks nothing of the ticket holder again, and names the order it adds to', async () => {
    more()

    expect(await stepHeading('Add-ons')).toBeDefined()
    const steps = within(screen.getByRole('navigation', { name: 'Steps of the order' }))
    expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1. Add-ons',
      '2. Merch',
      '3. Summary',
    ])
    expect(screen.getByText('More for the order ABCDEFGHJK')).toBeDefined()
    expect(screen.getByText(/Total: .*0[.,]00/)).toBeDefined()
    expect(screen.queryByLabelText(/name or nickname/)).toBeNull()
  })

  // B3: merchandise already bought is marked and can be ordered again; an add-on cannot.
  it('marks what was already ordered: an add-on cannot be taken again, merchandise can', async () => {
    more()
    await stepHeading('Add-ons')

    const room = screen.getByRole('checkbox', { name: /Sleeping room/ })
    expect(room.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Already ordered.')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Painting workshop/ }))
    expect(screen.getByText(/Total: .*40[.,]00/)).toBeDefined()
    press('Next')

    await stepHeading('Merch')
    const pin = screen
      .getAllByRole('listitem')
      .find((row) => within(row).queryByRole('heading', { name: 'Enamel pin' }))!
    expect(within(pin).getByText('Already ordered. You can order it again.')).toBeDefined()
    fireEvent.click(within(pin).getByRole('button', { name: 'Add to the order' }))
    expect(screen.getByText(/Total: .*55[.,]00/)).toBeDefined()
  })

  it('places an order that names the first one, with no ticket and the same ticket holder', async () => {
    saveDraft('convention-a', '2027', {
      ...kept({ step: 'summary', asVisitor: false }),
      ticketTypeId: null,
      ageBand: null,
      answers: {},
      addOnIds: [ids.workshop],
      extending: {
        orderId: 'order-first',
        number: 'ABCDEFGHJK',
        holderName: 'Ada Lovelace',
        ticketTypeId: ids.standard,
        addOnIds: [ids.room],
        itemIds: [ids.pin],
      },
    })
    more()
    await stepHeading('Summary')

    expect(screen.getByText(/joins the QR code of the order ABCDEFGHJK/)).toBeDefined()
    press('Select all required')
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of the provider/ }))
    press('Order and pay')

    await waitFor(() => expect(api.place).toHaveBeenCalled())
    const [, body, signedIn] = api.place.mock.calls[0] as [object, Record<string, unknown>, boolean]
    expect(signedIn).toBe(true)
    expect(body).toMatchObject({
      extendsOrderId: 'order-first',
      cart: { ticket: null, addOnIds: [ids.workshop], items: [] },
      holderName: 'Ada Lovelace',
      ageBand: null,
      customFieldAnswers: [],
      expectedTotalMinor: 4000,
    })
    expect(body).not.toHaveProperty('email')
    // Its own checkout is forgotten; the edition's other one is not touched.
    await waitFor(() => expect(loadDraft('convention-a', '2027', 'order-first')).toBeNull())
  })

  // The order a try placed, with its answer lost, is on the QR code of the order it adds to by
  // the time the page is loaded again. The checkout orders what it ordered: it is sent with the
  // key it was sent with before, and the shop answers with the order it placed then.
  it('sends the same placement key after a reload, with its own lost order on the QR code since', async () => {
    const lost = new TypeError('Failed to fetch')
    api.place.mockRejectedValueOnce(lost)
    const begun = {
      ...kept({
        step: 'summary',
        asVisitor: false,
        holderName: 'Ada Lovelace',
        consents: [termsAccepted],
        providerConsent: true,
      }),
      ticketTypeId: null,
      ageBand: null,
      answers: {},
      items: [{ variantId: ids.shirtM, quantity: 1 }],
      extending: {
        orderId: 'order-first',
        number: 'ABCDEFGHJK',
        holderName: 'Ada Lovelace',
        ticketTypeId: ids.standard,
        addOnIds: [ids.room],
        itemIds: [ids.pin],
      },
    }
    saveDraft('convention-a', '2027', begun)
    more()
    await stepHeading('Summary')
    press('Order and pay')
    await waitFor(() => expect(api.notify).toHaveBeenCalledWith(lost))

    cleanup()
    api.mine.mockResolvedValue([
      paid({
        bought: { ticketTypeId: ids.standard, addOnIds: [ids.room], itemIds: [ids.pin, ids.shirt] },
      }),
    ])
    more()
    await stepHeading('Summary')
    press('Order and pay')
    await waitFor(() => expect(api.leave).toHaveBeenCalled())

    expect(loadDraft('convention-a', '2027', 'order-first')).toBeNull()
    expect(begun.placementKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(sentKeys()).toEqual([begun.placementKey, begun.placementKey])
    expect(api.place.mock.calls[1]?.[1]).toMatchObject({
      extendsOrderId: 'order-first',
      cart: { ticket: null, addOnIds: [], items: [{ variantId: ids.shirtM, quantity: 1 }] },
    })
  })

  // A discount code lowers what is bought later as it lowers a first order: the shop prices the
  // cart as an addition to the order, which only the account's own quote can.
  it('takes a discount code: priced for the order it adds to, and placed with the code and that total', async () => {
    api.quote.mockResolvedValue({
      currency: 'PLN',
      lines: [
        {
          kind: 'add_on',
          addOnId: ids.workshop,
          name: 'Painting workshop',
          variant: [],
          quantity: 1,
          unitAmountMinor: 4000,
          amountMinor: 4000,
        },
        {
          kind: 'discount',
          name: 'craft20',
          variant: [],
          quantity: 1,
          unitAmountMinor: -800,
          amountMinor: -800,
        },
      ],
      totalMinor: 3200,
    })
    more()
    await stepHeading('Add-ons')
    fireEvent.click(screen.getByRole('checkbox', { name: /Painting workshop/ }))
    press('Next')
    await stepHeading('Merch')
    press('Next')
    await stepHeading('Summary')

    type('Discount code', 'CRAFT20')
    press('Apply the code')

    expect(await screen.findByRole('rowheader', { name: 'Discount code CRAFT20' })).toBeDefined()
    expect(api.quote).toHaveBeenCalledWith(
      { ticket: null, addOnIds: [ids.workshop], items: [] },
      'CRAFT20',
      'order-first',
    )
    const total = screen.getByRole('rowheader', { name: 'Total due' }).closest('tr')!
    expect(within(total).getByText(/32[.,]00/)).toBeDefined()
    press('Select all required')
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of the provider/ }))
    press('Order and pay')

    await waitFor(() => expect(api.place).toHaveBeenCalled())
    expect(api.place.mock.calls[0]![1]).toMatchObject({
      extendsOrderId: 'order-first',
      discountCode: 'CRAFT20',
      expectedTotalMinor: 3200,
    })
  })

  it('places nothing with nothing chosen, and says so at the Summary', async () => {
    more()
    await stepHeading('Add-ons')
    press('Next')
    await stepHeading('Merch')
    press('Next')
    await stepHeading('Summary')

    press('Select all required')
    press('Order')

    expect(await screen.findByText('Choose at least one add-on or item to order.')).toBeDefined()
    expect(api.place).not.toHaveBeenCalled()
  })

  // One English wording, two Polish ones: the button is an imperative, the page's title a noun
  // phrase like the portal's other titles, so the title carries a context of its own.
  it('titles the page in Polish as a page, not as the button that leads to it', async () => {
    more()
    expect(await screen.findByRole('heading', { name: 'Buy more', level: 1 })).toBeDefined()

    // The tests run from the application's own directory.
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/pl.po'), 'utf8')
    expect(catalog).toContain(
      'msgctxt "page title"\nmsgid "Buy more"\nmsgstr "Dokupowanie do zamówienia"',
    )
    expect(catalog).toMatch(/\.tsx\nmsgid "Buy more"\nmsgstr "Dokup"/)
  })

  // The page's title is not known until the order it adds to is read, so the wait draws none.
  it('waits with no title until the order it adds to is read, with one status', async () => {
    let answer!: (orders: object[]) => void
    api.mine.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    more()

    // While the edition is read and, after that, while the account's orders are.
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    await waitFor(() => expect(api.mine).toHaveBeenCalled())
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Steps of the order' })).toBeNull()

    act(() => answer([paid()]))

    expect(await screen.findByRole('heading', { name: 'Buy more', level: 1 })).toBeDefined()
    expect(screen.queryByRole('status')).toBeNull()
  })

  // B6: a visitor has no "Buy more".
  it('asks a visitor to sign in, and leads back to the shop for an order that cannot be added to', async () => {
    useSession.setState({ status: 'ready', account: null })
    more()
    expect(await screen.findByText('The sign-in')).toBeDefined()
    expect(api.mine).not.toHaveBeenCalled()
    cleanup()

    useSession.setState({ status: 'ready', account: account as never })
    api.mine.mockResolvedValue([paid({ status: 'awaiting-payment', bought: null })])
    more()
    expect(await screen.findByText('The shop')).toBeDefined()
    cleanup()

    api.mine.mockResolvedValue([paid({ edition: { id: 'edition-2', slug: '2026', name: 'Old' } })])
    more()
    expect(await screen.findByText('The shop')).toBeDefined()
  })
})
