import { i18n } from '@lingui/core'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { ShopSettingsPage } from './shop-settings-page'

const state = vi.hoisted<Partial<Levels>>(() => ({ shop: 'none' }))
const readSeller = vi.hoisted(() => vi.fn())
const putSeller = vi.hoisted(() => vi.fn())
const readAccount = vi.hoisted(() => vi.fn())
const connect = vi.hoisted(() => vi.fn())
const disconnect = vi.hoisted(() => vi.fn())
const readTestAccount = vi.hoisted(() => vi.fn())
const connectTest = vi.hoisted(() => vi.fn())
const disconnectTest = vi.hoisted(() => vi.fn())
const confirmActivation = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({ access: state }),
)
vi.mock('../api/shop', () => ({
  sellerOptions: () => ({ queryKey: ['shop', 'seller'], queryFn: readSeller }),
  putSellerOptions: () => ({ mutationFn: putSeller }),
  providerAccountOptions: () => ({ queryKey: ['shop', 'account'], queryFn: readAccount }),
  connectProviderAccountOptions: () => ({ mutationFn: connect }),
  disconnectProviderAccountOptions: () => ({ mutationFn: disconnect }),
  confirmProviderActivationOptions: () => ({ mutationFn: confirmActivation }),
  testProviderAccountOptions: () => ({
    queryKey: ['shop', 'test-account'],
    queryFn: readTestAccount,
  }),
  connectTestProviderAccountOptions: () => ({ mutationFn: connectTest }),
  disconnectTestProviderAccountOptions: () => ({ mutationFn: disconnectTest }),
  shopKey: () => ['shop'],
}))

const seller = {
  sellerName: 'Convention A Foundation',
  sellerAddress: 'ul. Przykładowa 1, 61-001 Poznań',
  sellerRegistrationNumber: 'KRS 0000000000',
  contactEmail: 'shop@convention-a.test',
  currency: 'PLN',
  complete: true,
}
const nothing = {
  sellerName: null,
  sellerAddress: null,
  sellerRegistrationNumber: null,
  contactEmail: null,
  currency: 'PLN',
  complete: false,
}
const account = {
  provider: 'fake',
  connectedAt: '2027-06-01T08:00:00.000Z',
  version: '0b7a3f55-6e2d-4a0e-9b1c-5d3c1f7e2a10',
  ready: true,
  missing: [],
  activationNeeded: false,
  activationConfirmedAt: '2027-06-01T08:00:00.000Z',
}

const view = () => renderWithProviders(<ShopSettingsPage />)

const section = (name: string) =>
  within(screen.getByRole('heading', { name, level: 2 }).closest('section')!)
const type = (
  label: string,
  value: string,
  scope: Pick<typeof screen, 'getByLabelText'> = screen,
) => fireEvent.change(scope.getByLabelText(label), { target: { value } })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.shop = 'none'
  readSeller.mockReset().mockResolvedValue(nothing)
  putSeller
    .mockReset()
    .mockImplementation(({ body }: { body: object }) =>
      Promise.resolve({ ...body, currency: 'PLN', complete: true }),
    )
  readAccount.mockReset().mockResolvedValue({
    account: null,
    notificationAddresses: {},
    providers: ['fake'],
    callsFrom: null,
  })
  connect
    .mockReset()
    .mockResolvedValue({ account, notificationAddresses: {}, providers: ['fake'], callsFrom: null })
  disconnect.mockReset().mockResolvedValue(undefined)
  readTestAccount.mockReset().mockResolvedValue({
    account: null,
    notificationAddresses: {},
    providers: ['fake', 'przelewy24'],
    callsFrom: null,
  })
  connectTest.mockReset().mockResolvedValue({
    account,
    notificationAddresses: {},
    providers: ['fake', 'przelewy24'],
    callsFrom: null,
  })
  disconnectTest.mockReset().mockResolvedValue(undefined)
  confirmActivation.mockReset()
})

afterEach(cleanup)

describe('ShopSettingsPage', () => {
  it('announces one wait while the seller and both accounts are read', () => {
    state.shop = 'read'
    for (const read of [readSeller, readAccount, readTestAccount]) {
      read.mockReturnValue(new Promise(() => {}))
    }

    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('is closed to a member without the shop, and asks the API nothing', () => {
    view()

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(readSeller).not.toHaveBeenCalled()
    expect(readAccount).not.toHaveBeenCalled()
  })

  it('names itself, and says what the details that are not set keep closed', async () => {
    state.shop = 'write'
    view()

    expect(await screen.findByText(/The details are incomplete/)).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Shop', level: 1 })).toBeDefined()
    expect(document.title).toBe('Shop · Convention A · OPOS panel')
    expect(screen.getByLabelText<HTMLInputElement>('Currency').value).toBe('PLN')
  })

  it("saves the seller's details, an emptied field as a part cleared", async () => {
    state.shop = 'write'
    readSeller.mockResolvedValue(seller)
    view()
    await screen.findByDisplayValue('Convention A Foundation')
    expect(screen.getByText('The details are complete.')).toBeDefined()

    type('Name of the seller', ' Convention A Association ')
    type('Register or tax number', '')
    fireEvent.click(screen.getByRole('button', { name: 'Save the details' }))

    await vi.waitFor(() => expect(putSeller).toHaveBeenCalledTimes(1))
    expect(putSeller.mock.calls[0]?.[0]).toEqual({
      body: {
        sellerName: 'Convention A Association',
        sellerAddress: seller.sellerAddress,
        sellerRegistrationNumber: null,
        contactEmail: seller.contactEmail,
      },
    })
  })

  it('tells a contact that is no email address beside its field, and sends nothing', async () => {
    state.shop = 'write'
    view()
    await screen.findByText(/The details are incomplete/)

    type('Contact email', 'shop')
    fireEvent.click(screen.getByRole('button', { name: 'Save the details' }))

    expect(
      await screen.findByText('Enter an email address, or leave the field empty.'),
    ).toBeDefined()
    expect(putSeller).not.toHaveBeenCalled()
  })

  it('shows everything to a member who reads the shop, with nothing to change it', async () => {
    state.shop = 'read'
    readSeller.mockResolvedValue(seller)
    readAccount.mockResolvedValue({
      account,
      notificationAddresses: {},
      providers: ['fake'],
      callsFrom: null,
    })
    view()

    await screen.findByDisplayValue('Convention A Foundation')
    expect(await screen.findByText('Ready to sell')).toBeDefined()
    expect(screen.getByLabelText('Name of the seller').matches(':disabled')).toBe(true)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByLabelText('Account')).toBeNull()
  })

  it('connects an account with the credentials its provider asks for', async () => {
    state.shop = 'write'
    readAccount
      .mockResolvedValueOnce({
        account: null,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
      .mockResolvedValue({
        account,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
    view()
    const provider = section('Payment provider account')
    expect(await provider.findByText('No payment provider account is connected.')).toBeDefined()
    const button = provider.getByRole('button', { name: 'Connect the account' })
    expect(button.hasAttribute('disabled')).toBe(true)

    type('Account', 'demo', provider)
    fireEvent.click(button)

    expect(await provider.findByText('Ready to sell')).toBeDefined()
    expect(connect.mock.calls[0]?.[0]).toEqual({
      body: { provider: 'fake', credentials: { account: 'demo' } },
    })
    // The credentials are given and never shown: the field is empty again.
    expect(provider.getByLabelText<HTMLInputElement>('Account').value).toBe('')
    expect(provider.getByText('at 2027-06-01T08:00:00.000Z')).toBeDefined()
  })

  it('asks Przelewy24 for its identifiers and keys, and the org for its two answers', async () => {
    state.shop = 'write'
    const around = {
      notificationAddresses: {},
      providers: ['fake', 'przelewy24'],
      callsFrom: '203.0.113.7',
    }
    readAccount
      .mockResolvedValueOnce({ account: null, ...around })
      .mockResolvedValue({ account, ...around })
    connect.mockResolvedValue({ account, ...around })
    view()
    const provider = section('Payment provider account')
    fireEvent.change(await provider.findByLabelText('Provider'), {
      target: { value: 'przelewy24' },
    })

    // Przelewy24 answers only to the addresses entered in its panel: the org reads which.
    expect(provider.getByText(/203\.0\.113\.7/)).toBeDefined()
    // The identifiers are shown as typed, the keys are not.
    expect(screen.getByLabelText<HTMLInputElement>('Merchant ID').type).toBe('text')
    expect(screen.getByLabelText<HTMLInputElement>('CRC key').type).toBe('password')
    type('Merchant ID', '123456')
    type('Point of sale ID', '123456')
    type('CRC key', 'crc-key')
    type('API key', 'api-key')
    fireEvent.click(provider.getByRole('checkbox', { name: /abandoned payment is off/ }))
    fireEvent.click(provider.getByRole('button', { name: 'Connect the account' }))

    await provider.findByText('Ready to sell')
    expect(connect.mock.calls[0]?.[0]).toEqual({
      body: {
        provider: 'przelewy24',
        credentials: {
          merchantId: '123456',
          posId: '123456',
          crc: 'crc-key',
          apiKey: 'api-key',
          sandbox: 'false',
          abandonedPaymentEmailOff: 'true',
        },
      },
    })
  })

  // Stripe sends every notification of an account to the one address its dashboard names: the
  // org reads which, and gives a restricted key and the signing secret of that endpoint
  // (docs/specs/0032-stripe.md, A1).
  it('asks Stripe for a restricted key and a signing secret, and shows where Stripe sends its notifications', async () => {
    state.shop = 'write'
    const around = {
      providers: ['fake', 'stripe'],
      callsFrom: '203.0.113.7',
      notificationAddresses: { stripe: 'https://api.opos.test/payments/stripe/notifications' },
    }
    const stripe = { ...account, provider: 'stripe' }
    readAccount
      .mockResolvedValueOnce({ account: null, ...around })
      .mockResolvedValue({ account: stripe, ...around })
    connect.mockResolvedValue({ account: stripe, ...around })
    const user = userEvent.setup()
    view()
    const provider = section('Payment provider account')
    // The fake provider has no such address.
    await provider.findByLabelText('Provider')
    expect(provider.queryByText(/payments\/stripe\/notifications/)).toBeNull()
    await user.selectOptions(provider.getByLabelText('Provider'), 'stripe')

    expect(
      provider.getByText(/https:\/\/api\.opos\.test\/payments\/stripe\/notifications/),
    ).toBeDefined()
    // Stripe answers any address: none is to be entered for its calls.
    expect(provider.queryByText(/203\.0\.113\.7/)).toBeNull()
    // Stripe offers of the two methods only those the account turned on, and says nothing of
    // the others.
    expect(
      provider.getByText(/turn on cards and BLIK in its payment methods settings/),
    ).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>('Restricted API key').type).toBe('password')
    expect(screen.getByLabelText<HTMLInputElement>('Webhook signing secret').type).toBe('password')
    await user.type(screen.getByLabelText('Restricted API key'), 'restricted-key')
    await user.type(screen.getByLabelText('Webhook signing secret'), 'signing-secret')
    await user.click(provider.getByRole('button', { name: 'Connect the account' }))

    await provider.findByText('Ready to sell')
    expect(connect.mock.calls[0]?.[0]).toEqual({
      body: {
        provider: 'stripe',
        credentials: { apiKey: 'restricted-key', webhookSecret: 'signing-secret' },
      },
    })
    // What only the first payment proves, and what is corrected when.
    expect(
      provider.getByText(
        /The signing secret and the key’s other permissions are confirmed only by the first payment/,
      ),
    ).toBeDefined()
  })

  it('tells where the address to enter comes from when the environment has none set', async () => {
    state.shop = 'write'
    readAccount.mockResolvedValue({
      account: null,
      notificationAddresses: {},
      providers: ['przelewy24'],
      callsFrom: null,
    })
    view()
    const provider = section('Payment provider account')

    expect(await provider.findByText(/Ask the OPOS administrators/)).toBeDefined()
  })

  it('says what an account that is not ready misses', async () => {
    state.shop = 'read'
    readAccount.mockResolvedValue({
      account: { ...account, ready: false, missing: ['fake.not-ready', 'p24.unknown'] },
      notificationAddresses: {},
      providers: ['fake'],
    })
    view()
    const provider = section('Payment provider account')

    expect(await provider.findByText('Not ready to sell')).toBeDefined()
    expect(provider.getByText('The fake provider reports this account as not ready.')).toBeDefined()
    // A condition this panel has no words for yet is told as a sentence that carries its code.
    expect(
      provider.getByText(
        'The provider reports a condition this panel cannot describe yet (code: p24.unknown).',
      ),
    ).toBeDefined()
  })

  // Przelewy24's access test checks the point of sale and the API key alone. The keys of the
  // account are corrected at any time; another merchant or point of sale is another account,
  // which the API takes only while no payment is under way.
  it('says of a ready Przelewy24 account what only the first payment confirms, and what is corrected when', async () => {
    state.shop = 'read'
    const p24 = { ...account, provider: 'przelewy24' }
    const note =
      'The CRC key and the merchant ID are confirmed only by the first payment a buyer starts. You can correct the API key and the CRC key of this account at any time. A different merchant ID or point of sale ID is a different account: like any other account, you can give it only when no payment is under way.'
    readAccount.mockResolvedValue({
      account: p24,
      notificationAddresses: {},
      providers: ['przelewy24'],
      callsFrom: null,
    })
    const { unmount } = view()

    expect(await section('Payment provider account').findByText(note)).toBeDefined()

    // An account that is not ready says what it misses, and nothing of a payment yet.
    unmount()
    readAccount.mockResolvedValue({
      account: { ...p24, ready: false, missing: ['przelewy24.abandoned-payment-email-on'] },
      notificationAddresses: {},
      providers: ['przelewy24'],
      callsFrom: null,
    })
    view()
    await section('Payment provider account').findByText('Not ready to sell')
    expect(screen.queryByText(note)).toBeNull()
  })

  // docs/specs/0031-confirm-a-provider-accounts-activation.md, A2, A3 and A6.
  describe('the activation of the account', () => {
    const waiting = {
      ...account,
      provider: 'przelewy24',
      ready: false,
      missing: ['provider.activation-unconfirmed'],
      activationNeeded: true,
      activationConfirmedAt: null,
    }
    const around = { providers: ['przelewy24'], callsFrom: null, notificationAddresses: {} }
    const box = (provider: ReturnType<typeof section>) =>
      provider.getByRole('checkbox', {
        name: 'Przelewy24 has verified this shop’s web address and activated the account',
      })

    it('names the missing confirmation, and offers a checkbox of the provider’s name for it', async () => {
      state.shop = 'write'
      readAccount.mockResolvedValue({ account: waiting, ...around })
      view()
      const provider = section('Payment provider account')

      expect(await provider.findByText('Not ready to sell')).toBeDefined()
      expect(
        provider.getByText(
          'It is not confirmed that the provider verified the shop’s web address and activated the account. Confirm it below once it has.',
        ),
      ).toBeDefined()
      expect(box(provider).getAttribute('aria-checked')).toBe('false')
    })

    it('gives the confirmation with no modal, says so, and shows the account ready with when', async () => {
      state.shop = 'write'
      const given = {
        account: {
          ...waiting,
          ready: true,
          missing: [],
          activationConfirmedAt: '2027-06-02T09:30:00.000Z',
        },
        ...around,
      }
      readAccount.mockResolvedValueOnce({ account: waiting, ...around }).mockResolvedValue(given)
      confirmActivation.mockResolvedValue(given)
      view()
      const provider = section('Payment provider account')
      await provider.findByText('Not ready to sell')

      await userEvent.setup().click(box(provider))

      await provider.findByText('Ready to sell')
      expect(confirmActivation.mock.calls[0]?.[0]).toEqual({
        body: { confirmed: true, version: waiting.version },
      })
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(box(provider).getAttribute('aria-checked')).toBe('true')
      expect(provider.getByText(/Confirmed on/)).toBeDefined()
    })

    it('takes it back with the same box', async () => {
      state.shop = 'write'
      readAccount
        .mockResolvedValueOnce({
          account: {
            ...waiting,
            ready: true,
            missing: [],
            activationConfirmedAt: '2027-06-02T09:30:00.000Z',
          },
          ...around,
        })
        .mockResolvedValue({ account: waiting, ...around })
      confirmActivation.mockResolvedValue({ account: waiting, ...around })
      view()
      const provider = section('Payment provider account')
      await provider.findByText('Ready to sell')

      await userEvent.setup().click(box(provider))

      await provider.findByText('Not ready to sell')
      expect(confirmActivation.mock.calls[0]?.[0]).toEqual({
        body: { confirmed: false, version: waiting.version },
      })
    })

    it('shows the box to a member who may only read, who cannot change it', async () => {
      state.shop = 'read'
      readAccount.mockResolvedValue({ account: waiting, ...around })
      view()
      const provider = section('Payment provider account')
      await provider.findByText('Not ready to sell')

      expect(box(provider).getAttribute('aria-disabled')).toBe('true')
    })

    it('has no box for an account that needs no confirmation', async () => {
      state.shop = 'write'
      readAccount.mockResolvedValue({
        account,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
      view()
      await section('Payment provider account').findByText('Ready to sell')

      expect(screen.queryByRole('checkbox', { name: /activated the account/ })).toBeNull()
    })

    it('has no box for the test account, even one that asks for confirmation', async () => {
      state.shop = 'write'
      readAccount.mockResolvedValue({ account: waiting, ...around })
      readTestAccount.mockResolvedValue({ account: waiting, ...around })
      view()
      const live = section('Payment provider account')
      await live.findByText('Not ready to sell')
      await section('Test account').findByText('Not ready to sell')

      expect(box(live)).toBeDefined()
      expect(screen.getAllByRole('checkbox', { name: /activated the account/ })).toHaveLength(1)
    })
  })

  it('says nothing of the kind of an account whose provider checks all it is given', async () => {
    state.shop = 'read'
    readAccount.mockResolvedValue({
      account,
      notificationAddresses: {},
      providers: ['fake'],
      callsFrom: null,
    })
    view()

    await section('Payment provider account').findByText('Ready to sell')
    expect(screen.queryByText(/confirmed only by the first payment/)).toBeNull()
  })

  it('offers no account to connect where the environment has no provider', async () => {
    state.shop = 'write'
    readAccount.mockResolvedValue({ account: null, notificationAddresses: {}, providers: [] })
    view()
    const provider = section('Payment provider account')

    expect(
      await provider.findByText('No payment provider can be connected in this environment yet.'),
    ).toBeDefined()
    expect(provider.queryByRole('button')).toBeNull()
  })

  it('asks in a modal before new credentials take the place of the stored ones', async () => {
    state.shop = 'write'
    readAccount.mockResolvedValue({
      account,
      notificationAddresses: {},
      providers: ['fake'],
      callsFrom: null,
    })
    view()
    const provider = section('Payment provider account')
    await provider.findByText('Ready to sell')

    type('Account', 'other', provider)
    fireEvent.click(provider.getByRole('button', { name: 'Replace the credentials' }))
    const dialog = screen.getByRole('alertdialog', {
      name: 'Replace the credentials of the payment provider account?',
    })
    expect(dialog.textContent).toContain('This action cannot be undone.')
    expect(connect).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace the credentials' }))

    await vi.waitFor(() => expect(connect).toHaveBeenCalledTimes(1))
    expect(connect.mock.calls[0]?.[0]).toEqual({
      body: { provider: 'fake', credentials: { account: 'other' } },
    })
  })

  // Giving new credentials is what the form is for; disconnecting is the quiet way out.
  it('makes replacing the credentials the main button and disconnecting a quiet one', async () => {
    state.shop = 'write'
    readAccount.mockResolvedValue({
      account,
      notificationAddresses: {},
      providers: ['fake'],
      callsFrom: null,
    })
    view()
    const provider = section('Payment provider account')
    await provider.findByText('Ready to sell')

    const classes = (name: string) => provider.getByRole('button', { name }).className.split(/\s+/)
    expect(classes('Replace the credentials')).toContain('bg-primary')
    expect(classes('Replace the credentials')).not.toContain('border-destructive')
    expect(classes('Disconnect the account')).toContain('border-destructive')
  })

  it('disconnects the account once its modal is confirmed', async () => {
    state.shop = 'write'
    readAccount
      .mockResolvedValueOnce({
        account,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
      .mockResolvedValue({
        account: null,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
    view()
    const provider = section('Payment provider account')
    await provider.findByText('Ready to sell')

    fireEvent.click(provider.getByRole('button', { name: 'Disconnect the account' }))
    const dialog = screen.getByRole('alertdialog', {
      name: 'Disconnect the payment provider account of Convention A?',
    })
    expect(dialog.textContent).toContain('This action cannot be undone.')
    expect(disconnect).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect the account' }))

    expect(await provider.findByText('No payment provider account is connected.')).toBeDefined()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, T1-T4.
  it('connects a test account beside the real one, a Przelewy24 one as a sandbox account', async () => {
    state.shop = 'write'
    const around = {
      notificationAddresses: {},
      providers: ['fake', 'przelewy24'],
      callsFrom: '203.0.113.7',
    }
    readTestAccount
      .mockResolvedValueOnce({ account: null, ...around })
      .mockResolvedValue({ account: { ...account, provider: 'przelewy24' }, ...around })
    connectTest.mockResolvedValue({ account: { ...account, provider: 'przelewy24' }, ...around })
    view()
    const test = section('Test account')
    expect(await test.findByText('No test account is connected.')).toBeDefined()
    // Every provider that has a sandbox is named for it.
    expect(test.getByText(/takes no money.*a Przelewy24 or Stripe sandbox account/)).toBeDefined()

    fireEvent.change(test.getByLabelText('Provider'), { target: { value: 'przelewy24' } })
    // A Przelewy24 sandbox answers only the addresses entered in its panel too.
    expect(test.getByText(/203\.0\.113\.7/)).toBeDefined()
    // A test account takes no money: it is a sandbox account, not asked whether it is one.
    expect(test.queryByRole('checkbox', { name: /sandbox account/ })).toBeNull()
    type('Merchant ID', '123456', test)
    type('Point of sale ID', '123456', test)
    type('CRC key', 'crc-key', test)
    type('API key', 'api-key', test)
    fireEvent.click(test.getByRole('checkbox', { name: /abandoned payment is off/ }))
    fireEvent.click(test.getByRole('button', { name: 'Connect the test account' }))

    expect(await test.findByText('Ready to sell')).toBeDefined()
    expect(connectTest.mock.calls[0]?.[0]).toEqual({
      body: {
        provider: 'przelewy24',
        credentials: {
          merchantId: '123456',
          posId: '123456',
          crc: 'crc-key',
          apiKey: 'api-key',
          sandbox: 'true',
          abandonedPaymentEmailOff: 'true',
        },
      },
    })
    expect(connect).not.toHaveBeenCalled()
  })

  it('disconnects the test account once its modal is confirmed', async () => {
    state.shop = 'write'
    readTestAccount
      .mockResolvedValueOnce({
        account,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
      .mockResolvedValue({
        account: null,
        notificationAddresses: {},
        providers: ['fake'],
        callsFrom: null,
      })
    view()
    const test = section('Test account')
    await test.findByText('Ready to sell')

    fireEvent.click(test.getByRole('button', { name: 'Disconnect the test account' }))
    const dialog = screen.getByRole('alertdialog', {
      name: 'Disconnect the test account of Convention A?',
    })
    expect(dialog.textContent).toContain('no shop of the convention can start a test')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect the test account' }))

    expect(await test.findByText('No test account is connected.')).toBeDefined()
    expect(disconnectTest).toHaveBeenCalledTimes(1)
    expect(disconnect).not.toHaveBeenCalled()
  })
})
