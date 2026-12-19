import { type Offer, type OpenedShopVerification } from '@opos/contract'

// What a verification link opens, for the tests of its pages: an edition not published, a shop
// that is not open, one ticket type, and the seller with its documents.

export const ids = {
  edition: '00000000-0000-4000-8000-000000000001',
  standard: '00000000-0000-4000-8000-000000000002',
  terms: '00000000-0000-4000-8000-000000000003',
  termsVersion: '00000000-0000-4000-8000-000000000004',
  policyVersion: '00000000-0000-4000-8000-000000000005',
  city: '00000000-0000-4000-8000-000000000006',
}

export const offer = (changes: Partial<Offer> = {}): Offer => ({
  open: false,
  testing: false,
  onSale: true,
  salesClosedMessage: null,
  currency: 'PLN',
  ageBands: null,
  ageBandSettings: {
    child: { blocked: false, message: null },
    teen: { blocked: false, message: null },
    adult: { blocked: false, message: null },
    senior: { blocked: false, message: null },
  },
  guardianConsentFormUrl: null,
  merchPreorderDeadline: null,
  merchOnly: false,
  discountCodesUsable: false,
  seller: {
    name: 'Seller Ltd',
    address: '1 Main St',
    registrationNumber: 'KRS 0000000000',
    contactEmail: 'shop@seller.test',
  },
  provider: {
    name: 'przelewy24',
    methods: ['blik', 'transfer', 'card'],
    consent: {
      text: { en: 'I accept the terms of the provider.', pl: 'Akceptuję regulamin dostawcy.' },
      links: [{ label: { en: 'Provider terms' }, url: 'https://provider.test/terms' }],
      selectAllAllowed: false,
    },
    maxEmailLength: 50,
    minTotalMinor: null,
  },
  documents: [
    { kind: 'shop-terms', title: 'Shop terms', versionId: ids.termsVersion },
    { kind: 'privacy-policy', title: 'Privacy policy', versionId: ids.policyVersion },
  ],
  consents: [
    {
      id: ids.terms,
      text: 'I accept the shop terms.',
      isRequired: true,
      documentVersionId: ids.termsVersion,
    },
  ],
  customFields: [{ id: ids.city, label: 'City you travel from', isRequired: true }],
  ticketTypes: [
    {
      id: ids.standard,
      name: 'Standard',
      shortDescription: 'All three days.',
      longDescription: 'Entry to every programme item.',
      notice: '',
      noticeKind: 'info',
      state: 'on-sale',
      priceMinor: 12000,
      supporterPrices: [],
      perks: [],
      ageBands: ['adult'],
      discountsExcluded: false,
      addOnIds: [],
      merchandiseItemIds: [],
    },
  ],
  addOns: [],
  items: [],
  ...changes,
})

export const opened = (changes: Partial<OpenedShopVerification> = {}): OpenedShopVerification => ({
  convention: {
    slug: 'convention-a',
    name: 'Convention A',
    defaultLocale: 'en',
    timezone: 'Europe/Warsaw',
    logo: null,
    linkPreview: { description: null, image: null },
  },
  edition: {
    id: ids.edition,
    slug: '2027',
    name: 'Convention A 2027',
    startsAt: '2027-06-01T08:00:00.000Z',
    endsAt: '2027-06-03T18:00:00.000Z',
    isActive: true,
    venueName: null,
    venueAddress: null,
    venueCity: null,
    venueLatitude: null,
    venueLongitude: null,
    venueNote: null,
  },
  parts: {
    partners: [],
    questions: [
      { id: '00000000-0000-4000-8000-000000000007', question: 'Is there food?', answer: 'Yes.' },
    ],
    gettingThere: { travelOptions: [], spots: [] },
  },
  offer: offer(),
  expiresAt: '2026-12-29T10:00:00.000Z',
  ...changes,
})
