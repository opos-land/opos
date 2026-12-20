import { type TicketType } from '@opos/contract'
import { describe, expect, it, vi } from 'vitest'
import { OfferService } from './offer.service'

// What the holder of a verification link sees of the shop (docs/specs/0030-shop-verification-link.md,
// V2-V5), made of the same reads as the shop's offer, with nothing but the repositories stubbed.

const now = new Date('2027-02-01T00:00:00.000Z')
const seller = {
  name: 'Seller Ltd',
  address: '1 Main St',
  registrationNumber: '0000000000',
  contactEmail: 'shop@seller.test',
}
const weekend = {
  id: 'weekend',
  editionId: 'e',
  name: 'Weekend',
  shortDescription: '',
  longDescription: '',
  notice: '',
  noticeKind: 'info',
  capacity: null,
  saleStartsAt: '2027-01-01T00:00:00.000Z',
  saleEndsAt: '2027-06-01T00:00:00.000Z',
  ageBands: ['adult'],
  discountsExcluded: false,
  shownOutsideSaleWindow: true,
  position: 1,
  hidden: false,
  tiers: [
    {
      amountMinor: 12000,
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-06-01T00:00:00.000Z',
    },
  ],
  supporterPrices: [],
  perks: [],
  addOnIds: [],
  merchandiseItemIds: [],
} as TicketType

/** The service over stubbed reads: a shop that is `closed` unless told, whose live account is `live`. */
function service({
  opened = false,
  live = 'przelewy24',
  ready,
}: { opened?: boolean; live?: string | null; ready?: string } = {}) {
  const provider = vi.fn((_: string, mode: string) =>
    Promise.resolve(mode === 'live' ? ready : 'fake'),
  )
  const connectedProvider = vi.fn(() => Promise.resolve(live ?? undefined))
  const anyUsable = vi.fn(() => Promise.resolve(true))
  const offers = {
    shop: () =>
      Promise.resolve({
        openedAt: opened ? now : null,
        testingSince: null,
        teenFromAge: null,
        adultFromAge: null,
        seniorFromAge: null,
        guardianConsentFormUrl: null,
        merchPreorderDeadline: null,
        merchOnlyEnabled: false,
        salesClosedMessage: 'Closed.',
      }),
    seller: () => Promise.resolve(seller),
    held: () => Promise.resolve({ ticketTypes: new Map(), addOns: new Map(), variants: new Map() }),
    provider,
    connectedProvider,
  }
  const offer = new OfferService(
    offers as never,
    { list: () => Promise.resolve([weekend, { ...weekend, id: 'secret', hidden: true }]) } as never,
    { list: () => Promise.resolve([]) } as never,
    { list: () => Promise.resolve([]) } as never,
    { list: () => Promise.resolve([]) } as never,
    { list: () => Promise.resolve([]) } as never,
    { list: () => Promise.resolve([]) } as never,
    {
      pages: (name: string) => ({
        requirements: { consent: null, maxEmailLength: 50 },
        methods: [name],
      }),
    } as never,
    { anyUsable } as never,
    { of: () => Promise.resolve({}) } as never,
  )
  return { offer, provider, connectedProvider, anyUsable }
}

describe('the offer under a verification link', () => {
  it('offers the catalog of a shop that is not open, as the open shop would, and says it is not open', async () => {
    const { offer } = service()

    const made = await offer.verification('tenant', 'e', now)

    expect(made).toMatchObject({ open: false, testing: false, onSale: true })
    expect(made.ticketTypes.map(({ id, state }) => ({ id, state }))).toEqual([
      { id: 'weekend', state: 'on-sale' },
    ])
    // The shop's own offer of a closed shop is empty: this one is not.
    expect((await service().offer.of('tenant', 'e', now)).ticketTypes).toEqual([])
  })

  it('names the seller of a shop that is not open, as the open shop will', async () => {
    const { offer } = service()

    expect((await offer.verification('tenant', 'e', now)).seller).toEqual(seller)
  })

  it('names the provider of the live account however far it is from ready, and never asks for the ready one', async () => {
    const { offer, connectedProvider, provider } = service({ live: 'przelewy24' })

    const made = await offer.verification('tenant', 'e', now)

    expect(made.provider).toMatchObject({ name: 'przelewy24' })
    expect(connectedProvider).toHaveBeenCalledWith('tenant')
    expect(provider).not.toHaveBeenCalled()
  })

  it('names no provider while the convention has connected no live account', async () => {
    const { offer } = service({ live: null })

    expect((await offer.verification('tenant', 'e', now)).provider).toBeNull()
  })

  it('takes no discount code, and asks no code of the edition', async () => {
    const { offer, anyUsable } = service()

    expect((await offer.verification('tenant', 'e', now)).discountCodesUsable).toBe(false)
    expect(anyUsable).not.toHaveBeenCalled()
  })

  it('leaves the shop open or in test mode out of what it says: it is the offer of a shop not open', async () => {
    const { offer } = service({ opened: true })

    expect(await offer.verification('tenant', 'e', now)).toMatchObject({
      open: false,
      testing: false,
    })
  })
})
