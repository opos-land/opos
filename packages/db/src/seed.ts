import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { and, eq, inArray, isNotNull, isNull, like, notInArray, or, sql } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import { grantAdmin } from './admins'
import { migrationDb } from './client'
import { demoAvatar, demoChart, demoPicture } from './demo-chart'
import { demoPdf } from './demo-pdf'
import { migrationUrl, reachableUrl } from './migration-url'
import {
  accountAvatars,
  accountFiles,
  accountProfiles,
  accountRecoveryCodes,
  accounts,
  addOnPictures,
  addOns,
  admins,
  editionConsents,
  editionCustomFields,
  editionDocuments,
  editionDocumentVersions,
  editionMemberships,
  editions,
  editionQuestions,
  editionAgeBands,
  editionShops,
  editionSpots,
  editionTravelOptions,
  invitationEditions,
  invitations,
  merchandiseItemPictures,
  merchandiseItems,
  merchandiseOptionAxes,
  merchandiseOptionValues,
  merchandiseSizeCharts,
  merchandiseVariants,
  merchandiseVariantValues,
  orderAccounts,
  orderConsents,
  orderCustomFieldAnswers,
  orderEmails,
  orderLines,
  orderLinks,
  orderQrCodeOrders,
  orderQrCodes,
  orders,
  partners,
  partnerSections,
  paymentAttempts,
  paymentProviderAccounts,
  profileReports,
  programItemLikes,
  programItems,
  programItemSpeakers,
  retiredTenantSlugs,
  shopSellers,
  scannerDevices,
  tenantLogos,
  tenantMemberships,
  tenants,
  ticketTypeAddOns,
  ticketTypeMerchandiseItems,
  ticketTypePerks,
  ticketTypePriceTiers,
  ticketTypes,
  ticketTypeSupporterPrices,
  uploadedFiles,
  discountCodeMerchandiseItems,
  discountCodes,
  discountCodeTicketTypes,
} from './schema'
import { open, orderQrCodeOf, providerAccountOf, seal, sealingKey } from './sealed'
import {
  FORMER_ADD_ON_NAMES,
  FORMER_AXIS_NAMES,
  FORMER_CONSENT_TEXTS,
  FORMER_CUSTOM_FIELD_LABELS,
  FORMER_EMAIL_SUBJECTS,
  FORMER_HOLDER_NAMES,
  FORMER_MERCHANDISE_ITEM_NAMES,
  FORMER_ORDER_NOTES,
  FORMER_PROGRAM_ITEM_TITLES,
  FORMER_REPORT_NOTES,
  FORMER_SCANNER_NAMES,
  FORMER_TICKET_TYPE_NAMES,
  FORMER_VALUE_LABELS,
} from './seed-former'
import { listSeed } from './seed-list'
import { createTenant, restoreTenant, suspendTenant } from './tenants'
import { totp } from './totp'

// Demo data. Idempotent: every run converges on the same rows.

type Access = 'none' | 'read' | 'write'

interface SeedAccount {
  email: string
  firstName: string
  lastName: string
  /** How everyone sees the account (docs/specs/0017-public-name.md); "Anon" when left out. */
  publicName?: string
  theme?: 'light' | 'dark'
}

/** The profile of a demo account (docs/specs/0016-public-profile.md, Seed). */
interface SeedProfile {
  email: string
  published?: boolean
  avatar?: boolean
  description?: string
  pronouns?: string
  city?: string
  links?: string[]
  interests?: (typeof accountProfiles.$inferInsert)['interests']
  /** Taken down by an admin, with the reason and the sentence for the account. */
  takenDown?: { reason: 'identity' | 'offensive' | 'spam'; note: string; reviewRequested: boolean }
  /** The reports of the profile, added once: a run that finds a report adds none. */
  reports?: { reason: 'identity' | 'offensive' | 'spam' | 'other'; note?: string; email?: string }[]
}

interface SeedMember {
  email: string
  /** `org` when left out; a head holds no permission of its own and never expires. */
  role?: 'head' | 'org'
  expired?: boolean
  tenant?: { settingsAccess?: Access; brandingAccess?: Access; shopConfigAccess?: Access }
  editions?: Record<
    string,
    {
      programAccess?: Access
      websiteContentAccess?: Access
      editionPageAccess?: Access
      ticketsAccess?: Access
    }
  >
}

/** An organizer invited and not in the team yet (docs/specs/0034-pending-invitations.md). */
interface SeedInvitation {
  email: string
  /** Sent long enough ago that its link no longer works. */
  expired?: boolean
  editions: NonNullable<SeedMember['editions']>
}

interface SeedItem {
  title: string
  description?: string
  speakers?: string[]
  likedBy?: string[]
}

type DocumentKind = (typeof editionDocuments.kind.enumValues)[number]

/** A legal document of a demo edition, published once as a PDF of these lines. */
interface SeedDocument {
  kind: DocumentKind
  title: string
  lines: string[]
}

/** A consent of a demo edition, in the order given; it may link the edition's document of a kind. */
interface SeedConsent {
  text: string
  isRequired: boolean
  document?: DocumentKind
}

type AgeBand = 'child' | 'teen' | 'adult' | 'senior'

/** A moment of a demo catalog, in whole days from the run: before it when below zero. */
type Days = number

interface SeedTicketType {
  name: string
  shortDescription: string
  longDescription: string
  /** The notice checkout shows of it (docs/specs/0033-ticket-type-notice.md). */
  notice?: { text: string; kind: 'info' | 'warning' | 'caution' }
  capacity?: number
  ageBands: AgeBand[]
  discountsExcluded?: boolean
  /** On sale from 90 days before the run until the edition ends, at these prices in turn. */
  tiers: { amountMinor: number; from: Days; until: Days | 'end' }[]
  supporterPrices?: number[]
  perks: string[]
  /** The add-ons and the items offered with it, by name. */
  addOns?: string[]
  items?: string[]
}

/** The size of a demo picture, which the seed draws from its name in these proportions. */
interface SeedPictureSize {
  width: number
  height: number
}

/** A demo picture of a merchandise item: its name, which is also its file's, and its size. */
interface SeedPicture extends SeedPictureSize {
  name: string
}

interface SeedAddOn {
  name: string
  description: string
  amountMinor: number
  kind: (typeof addOns.kind.enumValues)[number]
  capacity?: number
  placesLeftThreshold?: number
  /** Its picture, drawn from its name. */
  picture?: SeedPictureSize
}

interface SeedMerchandise {
  name: string
  description: string
  amountMinor: number
  perOrderLimit: number
  picturesIllustrative?: boolean
  /** Its pictures in their order, each drawn from its name. */
  pictures?: SeedPicture[]
  /** Left out, the item is sold as its one variant, with this stock; null while unlimited. */
  stock?: number | null
  /** Its axes with the labels of their values; `sizeCharts` gives each value a demo chart. */
  axes?: { name: string; values: string[]; sizeCharts?: boolean }[]
  /** The variants that exist, each by one label of each axis, with its stock. */
  variants?: { values: string[]; stock: number | null }[]
}

/** What a demo edition sells (docs/specs/0003-catalog.md). */
interface SeedCatalog {
  ageBands: { teenFromAge: number; adultFromAge: number; seniorFromAge: number }
  /** What the edition says of a band, and whether it sells it nothing (docs/specs/0026). */
  ageBandSettings: Partial<Record<AgeBand, { blocked: boolean; message: string }>>
  guardianConsentFormUrl: string
  /** How many days before the edition starts its merchandise stops selling without a limit. */
  preorderEndsDaysBefore: number
  merchOnly: boolean
  salesClosedMessage: string
  /** Where and when merchandise is handed over, as the page of an order says it. */
  pickupInformation: string | null
  /** When the edition is open, as its reminder tells a buyer. */
  openingHours: string
  /** How many days before the edition its reminder goes out. */
  reminderDaysBefore: number
  customFields: { label: string; isRequired: boolean }[]
  addOns: SeedAddOn[]
  items: SeedMerchandise[]
  ticketTypes: SeedTicketType[]
}

/** A try at paying a demo order at the fake provider. */
interface SeedAttempt {
  status: (typeof paymentAttempts.status.enumValues)[number]
  /** What the provider confirmed of one paid or refused; left out, what the order asked for. */
  paidAmountMinor?: number
  failureReason?: (typeof paymentAttempts.failureReason.enumValues)[number]
}

/**
 * A demo order: what it holds by the names of the catalog, at the prices the catalog has when it
 * is first seeded.
 */
interface SeedOrder {
  /** Its number, by which the seed finds it again. */
  number: string
  status: (typeof orders.status.enumValues)[number]
  /** Left out for a manual order, which an org placed. */
  email?: string
  holderName: string
  ageBand: (typeof orders.ageBand.enumValues)[number] | null
  ticketType?: string
  addOns?: string[]
  /** An item by its name, its variant by its values, and how many. */
  items?: { name: string; values?: string[]; quantity: number }[]
  /** The demo account the order is attached to. */
  account?: string
  /**
   * What was handed out of it at the edition, by the names of the catalog, marked in the panel a
   * day after it was paid.
   */
  handedOut?: string[]
  attempts?: SeedAttempt[]
  /** The emails it sent, listed as sent: the seed sends nothing. */
  emails?: (typeof orderEmails.kind.enumValues)[number][]
  /** Why an org recorded it in the panel; a complimentary one costs nothing. */
  manualReason?: (typeof orders.manualReason.enumValues)[number]
  note?: string
  /** An org changed its email: the QR code it had before is replaced by the one it has. */
  emailChanged?: boolean
  /** The discount code the buyer entered; its line carries what the code took off. */
  discountCode?: string
  /** The number of the order it was started from with "Buy more", whose QR code it joins. */
  extends?: string
  /**
   * An order link under the token `demo-order-link-<number>`, so that the demo can open the
   * order's page: one that still opens, or one that expired a day ago.
   */
  link?: 'valid' | 'expired'
  placedDaysAgo: number
}

/** A discount code of a demo edition; what it applies to is named as the catalog names it. */
interface SeedDiscountCode {
  code: string
  percent?: number
  amountMinor?: number
  usageLimit?: number
  ticketTypes?: string[]
  items?: string[]
}

/** The shop of a demo edition: what opening asks of the edition, and whether it is open. */
interface SeedEditionShop {
  open: boolean
  documents: SeedDocument[]
  consents: SeedConsent[]
  /** Left out, the edition sells nothing. */
  catalog?: SeedCatalog
  /** The orders placed of the catalog. */
  orders?: SeedOrder[]
  /** The discount codes of the edition, by what each applies to. */
  discountCodes?: SeedDiscountCode[]
  /** The scanners the edition's head enabled; a phone was paired with each, so none opens. */
  scanners?: { name: string; revoked?: boolean }[]
  /** What a shared link to the shop says (docs/specs/0024-link-previews.md). */
  linkPreviewDescription?: string
}

/** A partner of a demo edition, by its name; medium unless sized, shown unless hidden. */
interface SeedPartner {
  name: string
  size?: (typeof partners.size.enumValues)[number]
  url?: string
  description?: string
  hidden?: boolean
}

/** A section of a demo edition's partners, with its partners in their order. */
interface SeedPartnerSection {
  name: string
  partners: SeedPartner[]
}

/** A question of a demo edition's FAQ, by its wording; shown unless hidden. */
interface SeedQuestion {
  question: string
  answer: string
  hidden?: boolean
}

/** A travel option of a demo edition, by its name; a route has no point. */
interface SeedTravelOption {
  kind: (typeof editionTravelOptions.$inferInsert)['kind']
  name: string
  lines?: string[]
  walkMinutes?: number
  description?: string
  point?: [latitude: number, longitude: number]
}

/** A spot of a demo edition's map, by its name. */
interface SeedSpot {
  kind: (typeof editionSpots.$inferInsert)['kind']
  name: string
  description?: string
  openingHours?: string
  point: [latitude: number, longitude: number]
}

interface SeedEdition {
  slug: string
  name: string
  startsAt: Date
  endsAt: Date
  isActive: boolean
  isPublished: boolean
  /** Where the edition takes place, as its page and the list of editions show it. */
  venueName: string
  venueAddress: string
  venueCity: string
  /** The venue's point on the map of the portal's home page: the centre of its city. */
  venueLatitude: number
  venueLongitude: number
  program: SeedItem[]
  /** Left out, the edition has set nothing of its shop. */
  shop?: SeedEditionShop
  /** Its partners' sections in their order (docs/specs/0018-edition-partners.md). */
  partners?: SeedPartnerSection[]
  /** Its questions in their order (docs/specs/0019-edition-faq.md). */
  questions?: SeedQuestion[]
  /** A note on getting to the venue (docs/specs/0021-edition-map.md). */
  venueNote?: string
  /** What a shared link to its page says (docs/specs/0024-link-previews.md). */
  linkPreviewDescription?: string
  /** Its travel options and its spots in their order (docs/specs/0021-edition-map.md). */
  travelOptions?: SeedTravelOption[]
  spots?: SeedSpot[]
}

/** What a demo convention has set of its shop: its seller's details and its provider account. */
interface SeedShop {
  sellerName: string
  sellerAddress: string
  sellerRegistrationNumber: string
  contactEmail: string
  /** The credentials the fake provider takes as ready to sell. */
  credentials: Record<string, string>
}

interface SeedTenant {
  slug: string
  name: string
  defaultLocale: string
  timezone: string
  headEmail: string
  /** Suspended by the admin: off for everyone else, with everything it owns kept. */
  suspended?: boolean
  /** Its logo, drawn from its name. */
  logo?: SeedPictureSize
  /** Left out, the convention has set nothing of its shop. */
  shop?: SeedShop
  /** What a shared link to the convention's page says (docs/specs/0024-link-previews.md). */
  linkPreviewDescription?: string
  editions: SeedEdition[]
  team: SeedMember[]
  invitations?: SeedInvitation[]
}

const DEV_PASSWORD = 'password123'
/** The language every demo account reads the applications in, whatever its browser asks for. */
const DEMO_LOCALE = 'pl'
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

// The active editions start 60 days after the run, so their programme stays in the future.
const upcoming = (days: number, inDays = 60) => {
  const start = new Date(Date.now() + inDays * DAY)
  start.setUTCHours(8, 0, 0, 0)
  return { startsAt: start, endsAt: new Date(start.getTime() + days * DAY + 10 * HOUR) }
}

// Four programme items a day, two hours apart, from two hours after the edition starts.
const ITEMS_PER_DAY = 4
const slot = (edition: Pick<SeedEdition, 'startsAt'>, index: number) => {
  const day = Math.floor(index / ITEMS_PER_DAY)
  const hours = 2 + 2 * (index % ITEMS_PER_DAY)
  const startsAt = new Date(edition.startsAt.getTime() + day * DAY + hours * HOUR)
  return { startsAt, endsAt: new Date(startsAt.getTime() + 1.5 * HOUR) }
}

const ACCOUNTS: SeedAccount[] = [
  {
    email: 'head@convention-a.test',
    firstName: 'Anna',
    lastName: 'Nowak',
    publicName: 'Ania Nowak',
  },
  { email: 'program@convention-a.test', firstName: 'Piotr', lastName: 'Lis', publicName: 'Lisu' },
  { email: 'settings@convention-a.test', firstName: 'Ewa', lastName: 'Wilk' },
  {
    email: 'viewer@convention-a.test',
    firstName: 'Tomasz',
    lastName: 'Piekarski',
    theme: 'dark',
  },
  { email: 'expired@convention-a.test', firstName: 'Marek', lastName: 'Sowa' },
  { email: 'gate@convention-a.test', firstName: 'Ola', lastName: 'Kruk' },
  { email: 'head@convention-b.test', firstName: 'Joanna', lastName: 'Nowicka' },
  { email: 'head@convention-c.test', firstName: 'Igor', lastName: 'Bielik' },
  {
    email: 'speaker@example.com',
    firstName: 'Kasia',
    lastName: 'Mazur',
    publicName: 'Kasia „Mazurek” Mazur',
  },
  {
    email: 'attendee@example.com',
    firstName: 'Jan',
    lastName: 'Kowal',
    publicName: 'Jasiek',
  },
  { email: 'mfa@example.com', firstName: 'Maria', lastName: 'Zielińska' },
  { email: 'multi@example.com', firstName: 'Olga', lastName: 'Duda' },
  // The guest a code of 100% let in: an order with nothing to pay is an account's.
  { email: 'guest@example.com', firstName: 'Halina', lastName: 'Gościńska' },
  // The senior given the free ticket of the band: a free ticket is an account's, one an edition.
  { email: 'senior-guest@example.com', firstName: 'Zofia', lastName: 'Wolska' },
]

// The demo of the public profile: one published with every field set and an avatar, which a
// visitor reaches from the programme and which was reported twice; one its account never
// published; and one an admin took down, whose account asks for a review.
const PROFILES: SeedProfile[] = [
  {
    email: 'speaker@example.com',
    published: true,
    avatar: true,
    description:
      'Mistrzyni gry i autorka larpów.\nNa każdym konwencie prowadzi jednostrzały dla nowych graczy.',
    pronouns: 'ona/jej',
    city: 'Gdynia',
    links: ['https://example.com/kasia', 'https://example.org/one-shots'],
    interests: ['tabletop-rpg', 'larp', 'literature'],
    reports: [
      {
        reason: 'spam',
        note: 'Zgłoszenie demonstracyjne, które podało adres.',
        email: 'reporter@example.com',
      },
      { reason: 'other' },
    ],
  },
  {
    email: 'attendee@example.com',
    description: 'Gry planszowe i powieści fantasy.',
    city: 'Kraków',
    interests: ['board-games', 'literature'],
  },
  {
    email: 'multi@example.com',
    description: 'Ręcznie robione kości, wysyłka wszędzie.',
    links: ['https://example.com/dice'],
    takenDown: {
      reason: 'spam',
      note: 'Profil nie jest miejscem na reklamę.',
      reviewRequested: true,
    },
  },
]

// The accounts with two-factor authentication: a TOTP factor enrolled and verified
// through Supabase Auth, and ten recovery codes of the length the API issues.
const MFA_EMAIL = 'mfa@example.com'
// The admin: two-factor authentication on, as the role needs, and the role granted on that factor.
// On the local stack alone. The demo password and recovery codes are public: on the shared Dev
// anyone could sign in with them, replace the factor and wait for the next run to grant the role
// to the new one. On Dev a person's own account is granted the role with `pnpm db:admin:grant`.
const ADMIN: SeedAccount = { email: 'admin@example.com', firstName: 'Adam', lastName: 'Wrona' }
const SEEDS_ADMIN = process.env.OPOS_ENV === 'local'
const RECOVERY_CODES = Array.from(
  { length: 10 },
  (_, index) => `DEMORECOVERYCOD${'ABCDEFGHIJ'[index]}`,
)

// The text of every demo document says what it is: OPOS ships no legal text of its own.
const demoDocument = (kind: DocumentKind, title: string): SeedDocument => ({
  kind,
  title,
  lines: [
    'To jest dokument demonstracyjny konwentu demonstracyjnego.',
    'Zastępuje tekst, który konwent pisze sam, i nikogo nie wiąże.',
  ],
})

const SIZES = ['S', 'M', 'L', 'XL']

// What the coming edition of convention A sells. The T-shirt has a variant out of stock
// (women's XL) and one that does not exist (men's S).
const DEMO_CATALOG: SeedCatalog = {
  ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
  // The child band is blocked, a teen and a senior are told how they get in
  // (docs/specs/0026-age-band-messages-and-blocks.md, Seed).
  ageBandSettings: {
    child: {
      blocked: true,
      message: 'Dzieci poniżej 13 lat wchodzą za darmo pod opieką rodzica: nie kupuj im biletu.',
    },
    teen: {
      blocked: false,
      message: 'Nastolatek wchodzi z pisemną zgodą opiekuna, którą pokazuje przy wejściu.',
    },
    senior: {
      blocked: false,
      message:
        'Seniorzy od 65 lat mogą wziąć darmowy „Bilet seniora” albo kupić dowolny inny bilet.',
    },
  },
  guardianConsentFormUrl: 'https://convention-a.test/guardian-consent.pdf',
  preorderEndsDaysBefore: 21,
  merchOnly: true,
  salesClosedMessage: 'Sprzedaż jest na razie zamknięta. Do zobaczenia na konwencie.',
  pickupInformation:
    'Gadżety odbierzesz na stoisku z gadżetami w hali głównej, każdego dnia konwentu od 10:00 do 18:00. Pokaż kod QR zamówienia.',
  openingHours: 'Konwent jest otwarty codziennie od 10:00 do 20:00; wejście otwieramy o 9:30.',
  reminderDaysBefore: 3,
  customFields: [
    { label: 'Miasto, z którego przyjeżdżasz', isRequired: false },
    { label: 'Ulubiony fandom', isRequired: false },
  ],
  addOns: [
    {
      name: 'Warsztaty malowania figurek',
      description: 'Dwie godziny z malarzem; pędzle i farby w cenie.',
      amountMinor: 4000,
      kind: 'limited',
      capacity: 40,
      placesLeftThreshold: 10,
      picture: { width: 1200, height: 800 },
    },
    {
      name: 'Sala noclegowa',
      description: 'Miejsce na podłodze sali noclegowej. Weź karimatę i śpiwór.',
      amountMinor: 0,
      kind: 'headcount',
    },
  ],
  items: [
    {
      name: 'Koszulka',
      description:
        'Bawełniana koszulka z nadrukiem tej edycji.\n\n- **100% bawełny**, 180 g/m²\n- nadruk sitodrukiem, który się nie spiera\n\nOdbierzesz ją w punkcie informacyjnym przez cały konwent.',
      amountMinor: 8000,
      perOrderLimit: 5,
      picturesIllustrative: true,
      pictures: [
        { name: 'Koszulka – przód', width: 1200, height: 1200 },
        { name: 'Koszulka – tył', width: 1200, height: 1200 },
        { name: 'Koszulka – nadruk', width: 1600, height: 1000 },
      ],
      axes: [
        { name: 'Krój', values: ['Damski', 'Męski'], sizeCharts: true },
        { name: 'Rozmiar', values: SIZES },
      ],
      variants: [
        ...SIZES.map((size) => ({ values: ['Damski', size], stock: size === 'XL' ? 0 : null })),
        ...SIZES.slice(1).map((size) => ({ values: ['Męski', size], stock: null })),
      ],
    },
    {
      name: 'Przypinka',
      description: 'Twarda emaliowana przypinka, 3 cm.',
      amountMinor: 1500,
      perOrderLimit: 10,
      pictures: [{ name: 'Przypinka', width: 800, height: 1000 }],
      stock: 200,
    },
  ],
  ticketTypes: [
    {
      name: 'Standardowy',
      shortDescription: 'Wszystkie trzy dni konwentu.',
      longDescription: 'Wstęp na każdy punkt programu, do sali gier i na stoiska wystawców.',
      notice: {
        text: 'Jeżeli zgłosiłxś punkty programu, wstrzymaj się proszę z zakupem. Po przyjęciu twojego punktu dostaniesz wiadomość z **kodem rabatowym**.',
        kind: 'warning',
      },
      capacity: 800,
      ageBands: ['teen', 'adult', 'senior'],
      tiers: [
        { amountMinor: 12000, from: -90, until: 14 },
        { amountMinor: 15000, from: 14, until: 'end' },
      ],
      supporterPrices: [20000, 30000],
      perks: ['Identyfikator z twoim imieniem'],
      addOns: ['Warsztaty malowania figurek', 'Sala noclegowa'],
      items: ['Koszulka', 'Przypinka'],
    },
    {
      name: 'Wspierający',
      shortDescription: 'Wszystkie trzy dni i twoje imię wśród wspierających.',
      longDescription: 'Wszystko, co daje standardowy, oraz bonusy dla wspierających.',
      capacity: 100,
      ageBands: ['adult', 'senior'],
      discountsExcluded: true,
      tiers: [{ amountMinor: 40000, from: -90, until: 'end' }],
      perks: [
        'Identyfikator z twoim imieniem',
        'Przypinka wspierającego',
        'Twoje imię w informatorze',
      ],
      addOns: ['Sala noclegowa'],
      items: ['Koszulka', 'Przypinka'],
    },
    // The free ticket a senior is offered at checkout (docs/specs/0026, A8).
    {
      name: 'Bilet seniora',
      shortDescription: 'Wszystkie trzy dni konwentu, dla osób od 65 lat.',
      longDescription: 'Bezpłatny wstęp na każdy punkt programu dla seniorów.',
      ageBands: ['senior'],
      tiers: [{ amountMinor: 0, from: -90, until: 'end' }],
      perks: ['Identyfikator z twoim imieniem'],
      items: ['Koszulka', 'Przypinka'],
    },
  ],
}

// What the coming edition of convention B sells: one ticket type, and nothing to pick up.
const B_CATALOG: SeedCatalog = {
  ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
  ageBandSettings: {},
  guardianConsentFormUrl: 'https://convention-b.test/zgoda-opiekuna.pdf',
  preorderEndsDaysBefore: 14,
  merchOnly: false,
  salesClosedMessage: 'Sprzedaż jest na razie zamknięta.',
  pickupInformation: null,
  openingHours: 'Konwent jest otwarty od 10:00 do 22:00.',
  reminderDaysBefore: 3,
  customFields: [],
  addOns: [],
  items: [],
  ticketTypes: [
    {
      name: 'Jednodniowy',
      shortDescription: 'Cały dzień konwentu.',
      longDescription: 'Wstęp na każdy punkt programu.',
      capacity: 300,
      ageBands: ['child', 'teen', 'adult', 'senior'],
      tiers: [{ amountMinor: 6000, from: -90, until: 'end' }],
      perks: ['Opaska na rękę'],
    },
  ],
}

// An order in each status (docs/specs/0004-checkout-and-orders.md, Seed): among them one with a
// teen as its ticket holder, one of merchandise alone, one attached to a demo account, and a
// payment an order no longer needed. Their numbers use no character mistaken for another.
const DEMO_ORDERS: SeedOrder[] = [
  {
    number: 'DEMPAYWAT2',
    status: 'awaiting-payment',
    email: 'waiting@example.com',
    holderName: 'Demo Czekający',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    attempts: [{ status: 'started' }],
    placedDaysAgo: 0,
  },
  {
    number: 'DEMPAD2222',
    status: 'paid',
    email: 'attendee@example.com',
    holderName: 'Jan Kowal',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    addOns: ['Warsztaty malowania figurek', 'Sala noclegowa'],
    items: [
      { name: 'Koszulka', values: ['Męski', 'M'], quantity: 1 },
      { name: 'Przypinka', quantity: 2 },
    ],
    account: 'attendee@example.com',
    // Its entry and the pins were handed out, the T-shirt waits to be picked up
    // (docs/specs/0025-account-orders-across-conventions.md, Seed).
    handedOut: ['Standardowy', 'Przypinka'],
    // Paid twice: the second payment was one the order no longer needed, and was refused.
    attempts: [{ status: 'paid' }, { status: 'refused' }],
    emails: ['order-confirmation', 'payment-not-needed'],
    link: 'valid',
    placedDaysAgo: 6,
  },
  // What the demo account bought later with "Buy more" (docs/specs/0009-buyer-self-service.md,
  // Seed): an order of its own, on the QR code of the first.
  {
    number: 'DEMEXTEND2',
    status: 'paid',
    email: 'attendee@example.com',
    holderName: 'Jan Kowal',
    ageBand: null,
    items: [{ name: 'Przypinka', quantity: 1 }],
    account: 'attendee@example.com',
    extends: 'DEMPAD2222',
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation'],
    placedDaysAgo: 2,
  },
  {
    number: 'DEMTEEN222',
    status: 'paid',
    email: 'guardian@example.com',
    holderName: 'Demo Nastolatek',
    ageBand: 'teen',
    ticketType: 'Standardowy',
    attempts: [{ status: 'failed', failureReason: 'wrong-code' }, { status: 'paid' }],
    emails: ['order-confirmation'],
    link: 'expired',
    placedDaysAgo: 5,
  },
  // A senior, who bought the ticket of the band like any adult would, and one who was given the
  // free one, placed from an account as an order with nothing to pay is
  // (docs/specs/0026-age-band-messages-and-blocks.md, Seed).
  {
    number: 'DEMSENR222',
    status: 'paid',
    email: 'senior@example.com',
    holderName: 'Demo Senior',
    ageBand: 'senior',
    ticketType: 'Standardowy',
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation'],
    placedDaysAgo: 3,
  },
  {
    number: 'DEMSENF222',
    status: 'paid',
    email: 'senior-guest@example.com',
    holderName: 'Demo Seniorka',
    ageBand: 'senior',
    ticketType: 'Bilet seniora',
    items: [{ name: 'Przypinka', quantity: 1 }],
    account: 'senior-guest@example.com',
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation'],
    placedDaysAgo: 2,
  },
  {
    number: 'DEMMERCH22',
    status: 'paid',
    email: 'merch@example.com',
    holderName: 'Demo Gadżety',
    ageBand: null,
    items: [{ name: 'Przypinka', quantity: 3 }],
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation'],
    placedDaysAgo: 4,
  },
  // Orders that used a discount code (docs/specs/0008-discount-codes.md, Seed): a guest who came
  // in for nothing, from an account as an order with nothing to pay is placed, and the one buyer
  // a code of one use was for.
  {
    number: 'DEMGUEST22',
    status: 'paid',
    email: 'guest@example.com',
    holderName: 'Demo Gość Honorowy',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    discountCode: 'guest100',
    account: 'guest@example.com',
    emails: ['order-confirmation'],
    placedDaysAgo: 6,
  },
  {
    number: 'DEMFAN2222',
    status: 'paid',
    email: 'first-fan@example.com',
    holderName: 'Demo Pierwszy Fan',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    attempts: [{ status: 'paid' }],
    discountCode: 'firstfan',
    emails: ['order-confirmation'],
    placedDaysAgo: 9,
  },
  // A manual order of each reason (docs/specs/0006-order-management.md, Seed).
  {
    number: 'DEMMANUA22',
    status: 'paid-manual',
    holderName: 'Demo Gość',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    manualReason: 'desk',
    note: 'Zapłacono gotówką w kasie.',
    placedDaysAgo: 3,
  },
  {
    number: 'DEMNVCE222',
    status: 'paid-manual',
    holderName: 'Demo Firma',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    items: [{ name: 'Przypinka', quantity: 5 }],
    manualReason: 'invoice',
    note: 'Faktura 7/2026.',
    placedDaysAgo: 2,
  },
  {
    number: 'DEMCMPMT22',
    status: 'paid-manual',
    holderName: 'Demo Wolontariusz',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    manualReason: 'complimentary',
    placedDaysAgo: 2,
  },
  // A paid order whose email an org changed: it carries a new QR code, and the old one is kept
  // as replaced.
  {
    number: 'DEMCHANGE2',
    status: 'paid',
    email: 'new-address@example.com',
    holderName: 'Demo Zmieniony',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation', 'order-email-changed'],
    emailChanged: true,
    placedDaysAgo: 7,
  },
  {
    number: 'DEMEXPRD22',
    status: 'expired',
    email: 'late@example.com',
    holderName: 'Demo Spóźniony',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    attempts: [{ status: 'failed', failureReason: 'canceled' }],
    emails: ['order-expired'],
    placedDaysAgo: 3,
  },
  {
    number: 'DEMREVEW22',
    status: 'needs-review',
    email: 'review@example.com',
    holderName: 'Demo Do Wyjaśnienia',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    addOns: ['Sala noclegowa'],
    attempts: [{ status: 'paid', paidAmountMinor: 10000 }],
    emails: ['payment-under-review'],
    placedDaysAgo: 2,
  },
  {
    number: 'DEMDECNE22',
    status: 'declined',
    email: 'declined@example.com',
    holderName: 'Demo Odrzucony',
    ageBand: 'adult',
    ticketType: 'Standardowy',
    attempts: [{ status: 'paid', paidAmountMinor: 100 }],
    emails: ['payment-under-review'],
    placedDaysAgo: 8,
  },
  {
    number: 'DEMCANCE22',
    status: 'canceled',
    email: 'canceled@example.com',
    holderName: 'Demo Anulowany',
    ageBand: 'adult',
    ticketType: 'Wspierający',
    attempts: [{ status: 'paid' }],
    emails: ['order-confirmation'],
    placedDaysAgo: 9,
  },
]

const TENANTS: SeedTenant[] = [
  {
    slug: 'convention-a',
    name: 'Konwent A',
    logo: { width: 480, height: 240 },
    linkPreviewDescription: 'Fantastyka, gry i spotkania z autorami w Poznaniu, co roku w czerwcu.',
    defaultLocale: 'pl',
    timezone: 'Europe/Warsaw',
    headEmail: 'head@convention-a.test',
    // Ready to sell: the seller's details complete, and an account of the fake provider.
    shop: {
      sellerName: 'Fundacja Konwentu A',
      sellerAddress: 'ul. Przykładowa 1, 61-001 Poznań',
      sellerRegistrationNumber: 'KRS 0000000000',
      contactEmail: 'shop@convention-a.test',
      credentials: { account: 'demo' },
    },
    editions: [
      {
        slug: '2025',
        name: 'Konwent A 2025',
        startsAt: new Date('2025-06-13T08:00:00Z'),
        endsAt: new Date('2025-06-15T18:00:00Z'),
        isActive: false,
        isPublished: true,
        venueName: 'Hala Starego Browaru',
        venueAddress: 'ul. Przykładowa 12',
        venueCity: 'Poznań',
        venueLatitude: 52.4064,
        venueLongitude: 16.9252,
        program: [
          { title: 'Ceremonia otwarcia' },
          {
            title: 'Budowanie świata od zera',
            description:
              'Geografia, historia i wierzenia – w kolejności, w jakiej potrzebuje ich nowy świat.',
            speakers: ['speaker@example.com'],
          },
          { title: 'Historia gier fabularnych' },
          { title: 'Warsztaty zbroi kostiumowej' },
          {
            title: 'Złoczyńcy, których się pamięta',
            description:
              'Czego chce dobry antagonista i dlaczego czytelnik po części przyznaje mu rację.',
            speakers: ['speaker@example.com'],
          },
          { title: 'Poradnia projektowania gier planszowych' },
          { title: 'Folklor we współczesnej fantastyce' },
          { title: 'Ceremonia zamknięcia' },
        ],
        // Closed, and not ready to open: it has its shop terms and no privacy policy.
        shop: {
          open: false,
          documents: [demoDocument('shop-terms', 'Regulamin sklepu 2025')],
          consents: [],
        },
      },
      {
        slug: '2026',
        name: 'Konwent A 2026',
        ...upcoming(2),
        isActive: true,
        isPublished: true,
        venueName: 'Tereny Targowe, hala 3',
        venueAddress: 'ul. Przykładowa 40',
        venueCity: 'Poznań',
        venueLatitude: 52.4064,
        venueLongitude: 16.9252,
        venueNote: 'W sobotę parking przy hali zwykle jest pełny, lepiej przyjechać tramwajem.',
        linkPreviewDescription:
          'Trzy dni gier, prelekcji i warsztatów na Terenach Targowych. Zabierz znajomych!',
        travelOptions: [
          {
            kind: 'tram',
            name: 'Targi',
            lines: ['2', '5', '13'],
            walkMinutes: 4,
            description: 'Wysiądź w stronę hal, wejście jest po drugiej stronie ulicy.',
            point: [52.4072, 16.9238],
          },
          {
            kind: 'bus',
            name: 'Przykładowa',
            lines: ['167', '174'],
            walkMinutes: 3,
            point: [52.4056, 16.927],
          },
          { kind: 'train', name: 'Poznań Główny', walkMinutes: 12, point: [52.4022, 16.9116] },
          {
            kind: 'route',
            name: 'Z dworca Poznań Główny',
            walkMinutes: 12,
            description: 'Wyjdź na zachodnią stronę, przejdź kładką nad torami i idź prosto.',
          },
          {
            kind: 'car-park',
            name: 'Parking przy hali 3',
            walkMinutes: 1,
            description: 'Płatny, otwarty przez całą dobę.',
            point: [52.406, 16.9262],
          },
          { kind: 'bike-racks', name: 'Stojaki przy wejściu', point: [52.4065, 16.9255] },
        ],
        spots: [
          {
            kind: 'entrance',
            name: 'Wejście główne',
            openingHours: 'pt 16:00 – nd 18:00',
            point: [52.4066, 16.925],
          },
          {
            kind: 'ticket-desk',
            name: 'Kasa i akredytacja',
            description: 'W holu, po lewej od wejścia.',
            openingHours: 'pt 14:00–22:00, sob–nd 9:00–20:00',
            point: [52.4065, 16.9248],
          },
          { kind: 'building', name: 'Hala 5: strefa gier', point: [52.4058, 16.9241] },
          {
            kind: 'sleeping-room',
            name: 'Sala noclegowa w szkole',
            description: 'Szkoła przy ul. Przykładowej 18. Zabierz karimatę i śpiwór.',
            openingHours: 'pt 22:00 – nd 12:00',
            point: [52.408, 16.9225],
          },
        ],
        program: [
          { title: 'Ceremonia otwarcia' },
          {
            title: 'Mapy wymyślonych światów',
            description: 'Wybrzeża, rzeki i granice, które wyglądają, jakby tam wyrosły.',
            likedBy: ['attendee@example.com'],
          },
          { title: 'Prowadzenie pierwszej kampanii', likedBy: ['attendee@example.com'] },
          { title: 'Rekwizyty małym kosztem' },
          { title: 'Spójne systemy magii', likedBy: ['attendee@example.com'] },
          { title: 'Podstawy malowania figurek' },
          { title: 'Smoki w różnych kulturach' },
          { title: 'Bezpieczeństwo na larpach' },
          { title: 'Przekład literatury fantastycznej' },
          { title: 'Konkurs szybkiego malowania' },
          { title: 'Wieczór muzyki fantasy' },
          { title: 'Ceremonia zamknięcia' },
        ],
        // Open: every condition of opening holds.
        shop: {
          open: true,
          linkPreviewDescription: 'Akredytacje i koszulki konwentu już w sprzedaży.',
          documents: [
            demoDocument('shop-terms', 'Regulamin sklepu'),
            demoDocument('privacy-policy', 'Polityka prywatności'),
            demoDocument('edition-rules', 'Regulamin konwentu'),
          ],
          consents: [
            { text: 'Akceptuję regulamin sklepu.', isRequired: true, document: 'shop-terms' },
            {
              text: 'Znam politykę prywatności.',
              isRequired: true,
              document: 'privacy-policy',
            },
            { text: 'Chcę dostawać e-mailem wiadomości o konwencie.', isRequired: false },
          ],
          catalog: DEMO_CATALOG,
          discountCodes: [
            { code: 'early10', percent: 10, ticketTypes: ['Standardowy'] },
            { code: 'merch20', amountMinor: 2000, items: ['Koszulka'] },
            { code: 'guest100', percent: 100, ticketTypes: ['Standardowy'] },
            { code: 'firstfan', percent: 15, usageLimit: 1, ticketTypes: ['Standardowy'] },
          ],
          orders: DEMO_ORDERS,
          scanners: [{ name: 'Główne wejście' }, { name: 'Stoisko z gadżetami', revoked: true }],
        },
        // No logo: the seed puts nothing in the bucket, so the partners stand by their names.
        partners: [
          {
            name: 'Sponsorzy',
            partners: [
              {
                name: 'Wydawnictwo Smocza Łuska',
                size: 'large',
                url: 'https://smocza-luska.example',
                description: 'Wydawca gier fabularnych i planszowych, z nami od pierwszej edycji.',
              },
              {
                name: 'Kawiarnia Pod Kostką',
                description: 'Gry planszowe i kawa w centrum Poznania.',
              },
              { name: 'Pracownia Figurek Hebel', size: 'small' },
              { name: 'Sklep Kość i Karta', size: 'small', hidden: true },
            ],
          },
          {
            name: 'Partnerzy medialni',
            partners: [
              {
                name: 'Magazyn Kraina Fantastyki',
                url: 'https://kraina-fantastyki.example',
              },
              { name: 'Podcast Rzut na Inicjatywę', size: 'small' },
              { name: 'Radio Akademickie Fala', size: 'small' },
            ],
          },
        ],
        questions: [
          {
            question: 'Jak wejść na konwent?',
            answer:
              'Pokaż przy wejściu kod QR z zamówienia, w telefonie albo wydrukowany. Dostaniesz opaskę, którą nosisz do końca konwentu.\n\nJeśli kupujesz bilet na miejscu, kasa przy głównym wejściu jest otwarta przez cały czas trwania konwentu.',
          },
          {
            question: 'Czy mogę przyjść w przebraniu?',
            answer:
              'Tak, cosplay jest mile widziany. Repliki broni muszą być wykonane z lekkich materiałów i nie mogą przypominać prawdziwej broni.',
          },
          {
            question: 'Czy nastolatek może przyjść bez rodzica?',
            answer:
              'Tak, jeśli przyniesie pisemną zgodę opiekuna. Wzór zgody znajdziesz na https://convention-a.test/zgoda.',
          },
          {
            question: 'Gdzie zostawię bagaż?',
            answer: 'Przy szatni na parterze działa przechowalnia bagażu, czynna do 22:00.',
          },
          {
            question: 'Czy można nocować na miejscu?',
            answer:
              'Tak, w sleeproomie, z dodatkiem do biletu. Sleeproom jest otwarty **od 20:00 do 9:00**.\n\nZabierz:\n\n- karimatę,\n- śpiwór,\n- zatyczki do uszu.',
          },
          {
            question: 'Czy będzie strefa gier planszowych?',
            answer: 'Tak, przez cały konwent, z wypożyczalnią gier.',
            hidden: true,
          },
        ],
      },
      // Not published, its shop closed: what only its orgs see, the edition's page with a notice
      // and the shop's offer before it opens
      // (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md).
      {
        slug: 'preview',
        name: 'Konwent A – podgląd',
        ...upcoming(2, 420),
        isActive: false,
        isPublished: false,
        venueName: 'Tereny Targowe, hala 3',
        venueAddress: 'ul. Przykładowa 40',
        venueCity: 'Poznań',
        venueLatitude: 52.4064,
        venueLongitude: 16.9252,
        program: [{ title: 'Ceremonia otwarcia' }, { title: 'Ceremonia zamknięcia' }],
        shop: { open: false, documents: [], consents: [], catalog: DEMO_CATALOG },
      },
    ],
    team: [
      {
        email: 'program@convention-a.test',
        editions: { '2026': { programAccess: 'write', editionPageAccess: 'write' } },
      },
      { email: 'settings@convention-a.test', tenant: { settingsAccess: 'write' } },
      {
        email: 'viewer@convention-a.test',
        tenant: { settingsAccess: 'read' },
        editions: { '2026': { programAccess: 'read', editionPageAccess: 'read' } },
      },
      {
        email: 'expired@convention-a.test',
        expired: true,
        tenant: { settingsAccess: 'write' },
        editions: { '2026': { programAccess: 'write' } },
      },
      { email: 'gate@convention-a.test', editions: { '2026': { ticketsAccess: 'write' } } },
      { email: 'multi@example.com', role: 'head' },
    ],
    invitations: [
      { email: 'invited@convention-a.test', editions: { '2026': { ticketsAccess: 'write' } } },
      {
        email: 'unanswered@convention-a.test',
        expired: true,
        editions: { '2026': { ticketsAccess: 'read' } },
      },
    ],
  },
  {
    slug: 'convention-b',
    name: 'Konwent B',
    logo: { width: 320, height: 320 },
    defaultLocale: 'en',
    timezone: 'Europe/Prague',
    headEmail: 'head@convention-b.test',
    // Ready to sell, as convention A, with an account of the fake provider of its own.
    shop: {
      sellerName: 'Stowarzyszenie Konwentu B',
      sellerAddress: 'Vzorová 7, 110 00 Praha',
      sellerRegistrationNumber: 'IČO 00000000',
      contactEmail: 'shop@convention-b.test',
      credentials: { account: 'demo-b' },
    },
    editions: [
      {
        slug: '2026',
        name: 'Konwent B 2026',
        ...upcoming(1),
        isActive: true,
        isPublished: true,
        venueName: 'Dom Kultury nad Rzeką',
        venueAddress: 'Vzorová 7',
        venueCity: 'Praha',
        venueLatitude: 50.0755,
        venueLongitude: 14.4378,
        program: [
          { title: 'Powitanie' },
          { title: 'Wprowadzenie do larpów' },
          { title: 'Kartografia fantasy' },
          { title: 'Panel zamykający' },
        ],
        // Open, with one ticket type, and a paid order of the demo account, whose orders then
        // span two conventions (docs/specs/0025-account-orders-across-conventions.md, Seed).
        shop: {
          open: true,
          documents: [
            demoDocument('shop-terms', 'Regulamin sklepu'),
            demoDocument('privacy-policy', 'Polityka prywatności'),
          ],
          consents: [
            { text: 'Akceptuję regulamin sklepu.', isRequired: true, document: 'shop-terms' },
            { text: 'Znam politykę prywatności.', isRequired: true, document: 'privacy-policy' },
          ],
          catalog: B_CATALOG,
          orders: [
            {
              number: 'DEMBPAD222',
              status: 'paid',
              email: 'attendee@example.com',
              holderName: 'Jan Kowal',
              ageBand: 'adult',
              ticketType: 'Jednodniowy',
              account: 'attendee@example.com',
              attempts: [{ status: 'paid' }],
              emails: ['order-confirmation'],
              placedDaysAgo: 1,
            },
          ],
        },
      },
    ],
    team: [{ email: 'multi@example.com', role: 'head' }],
  },
  {
    slug: 'convention-c',
    name: 'Konwent C',
    defaultLocale: 'pl',
    timezone: 'Europe/Warsaw',
    headEmail: 'head@convention-c.test',
    suspended: true,
    editions: [
      {
        slug: '2026',
        name: 'Konwent C 2026',
        ...upcoming(1),
        isActive: true,
        isPublished: true,
        venueName: 'Klub Studencki',
        venueAddress: 'ul. Przykładowa 3',
        venueCity: 'Wrocław',
        venueLatitude: 51.1079,
        venueLongitude: 17.0385,
        program: [
          { title: 'Powitanie' },
          { title: 'Heraldyka wymyślonych królestw', likedBy: ['attendee@example.com'] },
          { title: 'Panel zamykający' },
        ],
      },
    ],
    team: [],
  },
]

// `pnpm db:seed --list` prints the data above and stops before it needs the environment.
if (process.argv.includes('--list')) {
  console.log(
    listSeed({
      password: DEV_PASSWORD,
      accounts: ACCOUNTS,
      admin: ADMIN,
      twoFactor: [MFA_EMAIL],
      profiles: PROFILES,
      tenants: TENANTS,
    }),
  )
  process.exit(0)
}

if (process.env.OPOS_ENV !== 'local' && process.env.OPOS_ENV !== 'dev') {
  console.error('The seed runs where OPOS_ENV is local or dev.')
  process.exit(1)
}

function required(name: string) {
  const value = process.env[name]
  if (!value) {
    console.error(`${name} is not set; run pnpm stack:init`)
    process.exit(1)
  }
  return value
}

// The Auth URL follows the rule of the database URL: a host off the loopback interface needs
// OPOS_ENV dev, so a remote Auth next to a local database gets no account.
let supabaseUrl: string
try {
  supabaseUrl = reachableUrl('SUPABASE_URL', required('SUPABASE_URL'))
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
const authUrl = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1`
const secretKey = required('SUPABASE_SECRET_KEY')

const db = migrationDb(migrationUrl())

// The key the API opens a provider account's credentials with seals the demo account's.
const credentialsKey = sealingKey(required('PAYMENT_CREDENTIALS_KEY'))

// The bucket the API reads holds the demo documents. Its address follows the rule of the database
// URL too: a bucket off the loopback interface needs OPOS_ENV dev.
const s3 = {
  endpoint: required('S3_ENDPOINT'),
  region: required('S3_REGION'),
  bucket: required('S3_BUCKET'),
  accessKeyId: required('S3_ACCESS_KEY_ID'),
  secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
}
try {
  reachableUrl('S3_ENDPOINT', s3.endpoint)
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
const bucket = new S3Client({
  endpoint: s3.endpoint,
  region: s3.region,
  credentials: { accessKeyId: s3.accessKeyId, secretAccessKey: s3.secretAccessKey },
  forcePathStyle: true,
  // An S3-compatible bucket takes the checksums S3 itself asks for, and no others.
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
})

/** The kind the API's storage keeps a version of a legal document as. */
const DOCUMENT_FILE_KIND = 'edition-document'
/** The kind the API declares for the size chart of a value of a merchandise item. */
const SIZE_CHART_FILE_KIND = 'merchandise-size-chart'
/** The sizes the API makes of a size chart's master, each an object beside it. */
const CHART_SIZES = ['small', 'large']
/** The kinds the API declares for the pictures the seed draws from a name, and their sizes. */
const MERCHANDISE_PICTURE_FILE_KIND = 'merchandise-picture'
const ADD_ON_PICTURE_FILE_KIND = 'add-on-picture'
const LOGO_FILE_KIND = 'convention-logo'
const PICTURE_SIZES = ['small', 'large']
/** The kind the API declares for an account's avatar, the label it keeps one under, and its sizes. */
const AVATAR_FILE_KIND = 'profile-avatar'
const AVATAR_LABEL = 'avatar'
const AVATAR_SIZES = ['large', 'small']

/**
 * Where the API's storage reads an edition's file that is no image: under its tenant and the
 * file, as `file` (apps/api/src/modules/files/owners.ts). An API test reads a seeded document
 * through the public route, so a change of the layout there fails it.
 */
const fileObjectKey = (tenantId: string, fileId: string) => `tenants/${tenantId}/${fileId}/file`

/** The object of the master of an edition's image, as the API's storage reads it. */
const masterObjectKey = (tenantId: string, fileId: string) => `tenants/${tenantId}/${fileId}/master`

/** An object the bucket gets once the rows that point at it are committed. */
interface PendingObject {
  key: string
  bytes: Buffer
  type: string
  /** Objects made of what this one replaces, which go once it is put. */
  stale?: string[]
}

/** A call to Supabase Auth, authorized by the secret key alone, or by a session on top of it. */
async function authCall<T = object>(
  method: string,
  path: string,
  body?: object,
  accessToken?: string,
) {
  const response = await fetch(`${authUrl}${path}`, {
    method,
    headers: {
      apikey: secretKey,
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${await response.text()}`)
  }
  return (await response.json().catch(() => ({}))) as T
}

/** The Supabase Auth admin API. */
const authAdmin = <T = object>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
) => authCall<T>(method, path, body)

async function ensureAccount(account: SeedAccount) {
  const [existing] = await db
    .select({ id: accounts.id, emailConfirmedAt: accounts.emailConfirmedAt })
    .from(accounts)
    .where(eq(accounts.email, account.email))
  // Every seed account is confirmed: createTenant and the invitations count no other.
  if (!existing) {
    await authAdmin('POST', '/admin/users', {
      email: account.email,
      password: DEV_PASSWORD,
      email_confirm: true,
    })
  } else if (!existing.emailConfirmedAt) {
    await authAdmin('PUT', `/admin/users/${existing.id}`, { email_confirm: true })
  }
  // The auth.users trigger created the row; the seed owns the names, the locale and the theme.
  await db
    .update(accounts)
    .set({
      firstName: account.firstName,
      lastName: account.lastName,
      publicName: account.publicName ?? null,
      locale: DEMO_LOCALE,
      theme: account.theme ?? null,
    })
    .where(eq(accounts.email, account.email))
}

/**
 * Gives the account a verified TOTP factor and ten unused recovery codes. The factor is enrolled
 * and verified through Supabase Auth as a person would, so its trigger sets `mfaEnabledAt`; a
 * verified factor is kept, so a rerun enrolls nothing.
 */
async function ensureTwoFactor(email: string) {
  const id = await accountId(email)
  const { factors: held = [] } = await authAdmin<{ factors?: { id: string; status: string }[] }>(
    'GET',
    `/admin/users/${id}`,
  )
  for (const factor of held.filter((factor) => factor.status !== 'verified')) {
    await authAdmin('DELETE', `/admin/users/${id}/factors/${factor.id}`)
  }
  if (!held.some((factor) => factor.status === 'verified')) {
    // Enrolling signs in with the dev password, which the person may have changed since; it is
    // set only here, so a rerun that finds the factor leaves the password alone.
    await authAdmin('PUT', `/admin/users/${id}`, { password: DEV_PASSWORD })
    await enrollFactor(email)
  }

  const hashes = RECOVERY_CODES.map((code) => createHash('sha256').update(code).digest('hex'))
  await db.transaction(async (tx) => {
    await tx
      .delete(accountRecoveryCodes)
      .where(
        and(
          eq(accountRecoveryCodes.accountId, id),
          notInArray(accountRecoveryCodes.codeHash, hashes),
        ),
      )
    for (const codeHash of hashes) {
      await tx
        .insert(accountRecoveryCodes)
        .values({ accountId: id, codeHash })
        .onConflictDoUpdate({
          target: [accountRecoveryCodes.accountId, accountRecoveryCodes.codeHash],
          set: { usedAt: null },
        })
    }
  })
}

/** Signs in with the dev password, enrolls a TOTP factor and verifies it with its own code. */
async function enrollFactor(email: string) {
  const session = await authCall<{ access_token: string }>('POST', '/token?grant_type=password', {
    email,
    password: DEV_PASSWORD,
  })
  const token = session.access_token
  const factor = await authCall<{ id: string; totp: { secret: string } }>(
    'POST',
    '/factors',
    { factor_type: 'totp', friendly_name: 'Authenticator' },
    token,
  )
  const secret = factor.totp.secret
  const challenge = await authCall<{ id: string }>(
    'POST',
    `/factors/${factor.id}/challenge`,
    {},
    token,
  )
  await authCall(
    'POST',
    `/factors/${factor.id}/verify`,
    { challenge_id: challenge.id, code: totp(secret, Date.now()) },
    token,
  )
  // The output of a local run stays on the developer's machine; on Dev it lands in the deploy log.
  if (process.env.OPOS_ENV === 'local') console.log(`${email} TOTP secret: ${secret}`)
}

/**
 * Grants the account the admin role unless a grant of its present factor stands, so a rerun
 * leaves no second entry in the log and a replaced factor gets a new grant.
 */
async function ensureAdmin(email: string) {
  const [grant] = await db
    .select({ stands: sql<boolean>`${admins.mfaEnabledAt} = ${accounts.mfaEnabledAt}` })
    .from(admins)
    .innerJoin(accounts, eq(accounts.id, admins.accountId))
    .where(eq(accounts.email, email))
  if (!grant?.stands) await grantAdmin(db, email)
}

async function accountId(email: string) {
  const [row] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.email, email))
  if (!row) throw new Error(`Seed account ${email} is missing`)
  return row.id
}

async function seedTenant(spec: SeedTenant) {
  // The seed owns the slugs of its tenants: one an admin deleted is retired for good, and freed
  // here, so the demo tenant returns.
  await db.delete(retiredTenantSlugs).where(eq(retiredTenantSlugs.slug, spec.slug))
  const [existing] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, spec.slug))
  const tenantId = existing
    ? existing.id
    : (
        await createTenant(db, {
          slug: spec.slug,
          name: spec.name,
          headEmail: spec.headEmail,
          defaultLocale: spec.defaultLocale,
          timezone: spec.timezone,
        })
      ).id

  const headId = await accountId(spec.headEmail)
  const team = await Promise.all(
    spec.team.map(async (member) => ({ ...member, id: await accountId(member.email) })),
  )
  const itemAccounts = new Set(
    spec.editions.flatMap(({ program }) =>
      program.flatMap(({ speakers = [], likedBy = [] }) => [...speakers, ...likedBy]),
    ),
  )
  const accountIds = new Map(
    await Promise.all(
      [...itemAccounts].map(async (email) => [email, await accountId(email)] as const),
    ),
  )

  const objects: PendingObject[] = []
  await db.transaction(async (tx) => {
    await renameFormerDemoData(
      tx,
      tenantId,
      spec.editions.flatMap((edition) => (edition.shop?.orders ?? []).map((order) => order.number)),
    )
    await tx
      .update(tenants)
      .set({
        name: spec.name,
        defaultLocale: spec.defaultLocale,
        timezone: spec.timezone,
        linkPreviewDescription: spec.linkPreviewDescription ?? null,
      })
      .where(eq(tenants.id, tenantId))

    // Inactive editions first: the partial unique index allows one active edition at a time.
    const editionIds = new Map<string, string>()
    for (const { program, ...edition } of [...spec.editions].sort(
      (a, b) => +a.isActive - +b.isActive,
    )) {
      const [row] = await tx
        .insert(editions)
        .values({ tenantId, ...edition })
        .onConflictDoUpdate({
          target: [editions.tenantId, editions.slug],
          set: {
            name: edition.name,
            startsAt: edition.startsAt,
            endsAt: edition.endsAt,
            isActive: edition.isActive,
            isPublished: edition.isPublished,
            venueName: edition.venueName,
            venueAddress: edition.venueAddress,
            venueCity: edition.venueCity,
            venueLatitude: edition.venueLatitude,
            venueLongitude: edition.venueLongitude,
            venueNote: edition.venueNote ?? null,
            linkPreviewDescription: edition.linkPreviewDescription ?? null,
          },
        })
        .returning({ id: editions.id })
      const editionId = row!.id
      editionIds.set(edition.slug, editionId)

      // A programme item has no natural key: its title identifies it within a seeded edition.
      for (const [index, item] of program.entries()) {
        const values = {
          title: item.title,
          description: item.description ?? null,
          ...slot(edition, index),
        }
        const [existing] = await tx
          .select({ id: programItems.id })
          .from(programItems)
          .where(and(eq(programItems.editionId, editionId), eq(programItems.title, item.title)))
        const [saved] = existing
          ? await tx
              .update(programItems)
              .set(values)
              .where(eq(programItems.id, existing.id))
              .returning({ id: programItems.id })
          : await tx
              .insert(programItems)
              .values({ tenantId, editionId, ...values })
              .returning({ id: programItems.id })
        const onItem = (email: string) => ({
          tenantId,
          programItemId: saved!.id,
          accountId: accountIds.get(email)!,
        })
        for (const email of item.speakers ?? []) {
          await tx.insert(programItemSpeakers).values(onItem(email)).onConflictDoNothing()
        }
        for (const email of item.likedBy ?? []) {
          await tx.insert(programItemLikes).values(onItem(email)).onConflictDoNothing()
        }
      }
    }

    if (spec.logo) objects.push(...(await seedLogo(tx, tenantId, spec.name, spec.logo)))
    if (spec.shop) await seedShop(tx, tenantId, spec.shop)
    for (const edition of spec.editions) {
      if (!edition.shop) continue
      const editionId = editionIds.get(edition.slug)!
      objects.push(...(await seedEditionShop(tx, tenantId, editionId, edition.shop)))
      if (edition.shop.catalog) {
        objects.push(...(await seedCatalog(tx, tenantId, editionId, edition, edition.shop.catalog)))
      }
      for (const code of edition.shop.discountCodes ?? []) {
        await seedDiscountCode(tx, tenantId, editionId, code)
      }
      for (const order of edition.shop.orders ?? []) {
        await seedOrder(tx, { tenantId, editionId, conventionName: spec.name }, order)
      }
    }
    for (const edition of spec.editions) {
      if (edition.partners) {
        await seedPartners(tx, tenantId, editionIds.get(edition.slug)!, edition.partners)
      }
      if (edition.questions) {
        await seedQuestions(tx, tenantId, editionIds.get(edition.slug)!, edition.questions)
      }
      if (edition.travelOptions) {
        await seedTravelOptions(tx, tenantId, editionIds.get(edition.slug)!, edition.travelOptions)
      }
      if (edition.spots) {
        await seedSpots(tx, tenantId, editionIds.get(edition.slug)!, edition.spots)
      }
    }

    // A head holds no permission of its own and never expires.
    const asHead = (id: string) => ({
      id,
      role: 'head' as const,
      expiresAt: null,
      tenant: {} as NonNullable<SeedMember['tenant']>,
      editions: {} as NonNullable<SeedMember['editions']>,
    })
    let headMembershipId: string | undefined
    const members = [
      asHead(headId),
      ...team.map((member) =>
        member.role === 'head'
          ? asHead(member.id)
          : {
              id: member.id,
              role: 'org' as const,
              expiresAt: member.expired ? new Date(Date.now() - DAY) : null,
              tenant: member.tenant ?? {},
              editions: member.editions ?? {},
            },
      ),
    ]
    for (const member of members) {
      const access = {
        role: member.role,
        settingsAccess: member.tenant.settingsAccess ?? 'none',
        brandingAccess: member.tenant.brandingAccess ?? 'none',
        shopConfigAccess: member.tenant.shopConfigAccess ?? 'none',
        expiresAt: member.expiresAt,
      }
      const [membership] = await tx
        .insert(tenantMemberships)
        .values({ accountId: member.id, tenantId, ...access })
        .onConflictDoUpdate({
          target: [tenantMemberships.accountId, tenantMemberships.tenantId],
          set: access,
        })
        .returning({ id: tenantMemberships.id })
      if (member.id === headId) headMembershipId = membership!.id

      for (const [slug, permissions] of Object.entries(member.editions)) {
        const editionAccess = {
          programAccess: permissions.programAccess ?? 'none',
          websiteContentAccess: permissions.websiteContentAccess ?? 'none',
          editionPageAccess: permissions.editionPageAccess ?? 'none',
          ticketsAccess: permissions.ticketsAccess ?? 'none',
        }
        await tx
          .insert(editionMemberships)
          .values({
            tenantId,
            tenantMembershipId: membership!.id,
            editionId: editionIds.get(slug)!,
            ...editionAccess,
          })
          .onConflictDoUpdate({
            target: [editionMemberships.tenantMembershipId, editionMemberships.editionId],
            set: editionAccess,
          })
      }
    }

    // Sent by the head. A run moves their time on, so one stays pending and the other expired.
    for (const invitation of spec.invitations ?? []) {
      const createdAt = new Date(Date.now() - (invitation.expired ? 10 * DAY : HOUR))
      const sent = {
        role: 'org' as const,
        sentByMembershipId: headMembershipId!,
        createdAt,
        validUntil: new Date(createdAt.getTime() + 7 * DAY),
      }
      const [kept] = await tx
        .insert(invitations)
        .values({ tenantId, email: invitation.email, ...sent })
        .onConflictDoUpdate({ target: [invitations.tenantId, invitations.email], set: sent })
        .returning({ id: invitations.id })
      for (const [slug, access] of Object.entries(invitation.editions)) {
        await tx
          .insert(invitationEditions)
          .values({
            tenantId,
            invitationId: kept!.id,
            editionId: editionIds.get(slug)!,
            ...access,
          })
          .onConflictDoUpdate({
            target: [invitationEditions.invitationId, invitationEditions.editionId],
            set: access,
          })
      }
    }

    // The scanners of an edition (docs/specs/0007-scanner.md, Seed), enabled by the head. A
    // phone was paired with each long ago, under a code and a token nobody holds: the seed opens
    // no device. None is given an end of its own: each follows its edition.
    for (const edition of spec.editions) {
      const editionId = editionIds.get(edition.slug)!
      for (const scanner of edition.shop?.scanners ?? []) {
        const [existing] = await tx
          .select({ id: scannerDevices.id })
          .from(scannerDevices)
          .where(
            and(eq(scannerDevices.editionId, editionId), eq(scannerDevices.name, scanner.name)),
          )
        if (existing) continue
        const secret = () => createHash('sha256').update(randomBytes(32)).digest('hex')
        const pairedAt = new Date(Date.now() - 7 * DAY)
        await tx.insert(scannerDevices).values({
          tenantId,
          editionId,
          name: scanner.name,
          enabledByMembershipId: headMembershipId ?? null,
          pairingCodeHash: secret(),
          pairingExpiresAt: new Date(pairedAt.getTime() + 15 * 60 * 1000),
          pairedAt,
          tokenHash: secret(),
          revokedAt: scanner.revoked ? new Date(Date.now() - DAY) : null,
        })
      }
    }
  })

  // The rows are committed: the bucket gets the files they point at.
  await putObjects(objects)

  // A demo tenant is suspended or not as the list says, whatever an admin did to it since.
  await (spec.suspended ? suspendTenant(db, tenantId) : restoreTenant(db, tenantId))
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * Renames the rows of a demo tenant an English run of the seed left to their Polish names
 * (seed-former.ts), and empties the English text of its demo orders' emails, which the run then
 * writes anew. A row whose text a demo changed since is left as it is.
 */
async function renameFormerDemoData(tx: Tx, tenantId: string, orderNumbers: string[]) {
  const rename = async <T extends PgTable & { tenantId: PgColumn }>(
    table: T,
    field: keyof T['$inferInsert'] & keyof T,
    names: Record<string, string>,
  ) => {
    for (const [former, polish] of Object.entries(names)) {
      await tx
        .update(table)
        .set({ [field]: polish } as Partial<T['$inferInsert']>)
        .where(and(eq(table.tenantId, tenantId), eq(table[field] as PgColumn, former)))
    }
  }
  await rename(programItems, 'title', FORMER_PROGRAM_ITEM_TITLES)
  await rename(ticketTypes, 'name', FORMER_TICKET_TYPE_NAMES)
  await rename(addOns, 'name', FORMER_ADD_ON_NAMES)
  await rename(merchandiseItems, 'name', FORMER_MERCHANDISE_ITEM_NAMES)
  await rename(merchandiseOptionAxes, 'name', FORMER_AXIS_NAMES)
  await rename(merchandiseOptionValues, 'label', FORMER_VALUE_LABELS)
  await rename(editionCustomFields, 'label', FORMER_CUSTOM_FIELD_LABELS)
  await rename(editionConsents, 'text', FORMER_CONSENT_TEXTS)
  await rename(scannerDevices, 'name', FORMER_SCANNER_NAMES)
  await rename(orders, 'holderName', FORMER_HOLDER_NAMES)
  await rename(orders, 'note', FORMER_ORDER_NOTES)
  if (orderNumbers.length === 0) return
  await tx
    .update(orderEmails)
    .set({ subject: null, body: null })
    .where(
      and(
        eq(orderEmails.tenantId, tenantId),
        inArray(
          orderEmails.orderId,
          tx
            .select({ id: orders.id })
            .from(orders)
            .where(and(eq(orders.tenantId, tenantId), inArray(orders.number, orderNumbers))),
        ),
        or(...FORMER_EMAIL_SUBJECTS.map((subject) => like(orderEmails.subject, subject))),
      ),
    )
}

/**
 * Puts the objects of rows that are committed. A file already there is put again with the same
 * bytes, so a bucket that lost one gets it back.
 */
async function putObjects(objects: PendingObject[]) {
  for (const { key, bytes, type, stale = [] } of objects) {
    await bucket.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        Body: bytes,
        ContentType: type,
      }),
    )
    if (stale.length > 0) {
      await bucket.send(
        new DeleteObjectsCommand({
          Bucket: s3.bucket,
          Delete: { Objects: stale.map((Key) => ({ Key })) },
        }),
      )
    }
  }
}

/**
 * The profile of a demo account, as the list says whatever was done to it since: what it holds,
 * whether it is published or taken down, and its avatar. The identifier of its page is the
 * database's and stays, so a link to a demo profile keeps working across runs. Its reports are
 * added once.
 */
async function seedProfile(profile: SeedProfile) {
  const id = await accountId(profile.email)
  const down = profile.takenDown
  const objects = await db.transaction(async (tx) => {
    await tx.insert(accountProfiles).values({ accountId: id }).onConflictDoNothing()
    await tx
      .update(accountProfiles)
      .set({
        description: profile.description ?? null,
        pronouns: profile.pronouns ?? null,
        city: profile.city ?? null,
        links: profile.links ?? [],
        interests: profile.interests ?? [],
        // The moment a profile was published or taken down stays the one of its first run.
        publishedAt:
          profile.published && !down ? sql`coalesce(${accountProfiles.publishedAt}, now())` : null,
        takenDownAt: down ? sql`coalesce(${accountProfiles.takenDownAt}, now())` : null,
        takenDownReason: down?.reason ?? null,
        takenDownNote: down?.note ?? null,
        takenDownAfterReport: down ? false : null,
        reviewRequestedAt: down?.reviewRequested
          ? sql`coalesce(${accountProfiles.reviewRequestedAt}, now())`
          : null,
      })
      .where(eq(accountProfiles.accountId, id))

    for (const [former, polish] of Object.entries(FORMER_REPORT_NOTES)) {
      await tx
        .update(profileReports)
        .set({ note: polish })
        .where(and(eq(profileReports.accountId, id), eq(profileReports.note, former)))
    }
    const [reported] = await tx
      .select({ id: profileReports.id })
      .from(profileReports)
      .where(eq(profileReports.accountId, id))
      .limit(1)
    if (!reported && profile.reports?.length) {
      await tx.insert(profileReports).values(
        profile.reports.map((report) => ({
          accountId: id,
          reason: report.reason,
          note: report.note ?? null,
          email: report.email ?? null,
          // The language its emails are written in goes with the address alone.
          locale: report.email ? DEMO_LOCALE : null,
        })),
      )
    }
    return profile.avatar ? [await seedAvatar(tx, id)] : []
  })
  await putObjects(objects)
}

/**
 * The avatar of a demo profile: a disc drawn by code, kept as the master the API makes its sizes
 * from, under the label the API keeps an avatar under.
 */
async function seedAvatar(tx: Tx, accountId: string): Promise<PendingObject> {
  const avatar = demoAvatar()
  const file = {
    contentType: 'image/png',
    size: avatar.bytes.length,
    sha256: createHash('sha256').update(avatar.bytes).digest('hex'),
    name: AVATAR_LABEL,
    width: avatar.width,
    height: avatar.height,
  }
  const [held] = await tx
    .select({ fileId: accountAvatars.fileId, sha256: accountFiles.sha256 })
    .from(accountAvatars)
    .innerJoin(accountFiles, eq(accountFiles.id, accountAvatars.fileId))
    .where(eq(accountAvatars.accountId, accountId))
  let fileId = held?.fileId
  // The API keeps the sizes it made of a master: those of a master drawn anew go with it.
  const redrawn = held !== undefined && held.sha256 !== file.sha256
  if (fileId) {
    // The seed owns its demo files: an avatar drawn anew since the last run is the file's new bytes.
    await tx.update(accountFiles).set(file).where(eq(accountFiles.id, fileId))
  } else {
    const [kept] = await tx
      .insert(accountFiles)
      .values({ accountId, kind: AVATAR_FILE_KIND, ...file })
      .returning({ id: accountFiles.id })
    fileId = kept!.id
    await tx.insert(accountAvatars).values({ accountId, fileId })
  }
  const key = `accounts/${accountId}/${fileId}/master`
  return {
    key,
    bytes: avatar.bytes,
    type: 'image/png',
    stale: redrawn ? AVATAR_SIZES.map((size) => key.replace(/master$/, size)) : [],
  }
}

/**
 * The seller's details and the provider account of a demo convention. The account is kept while
 * its credentials open to the demo ones: its row is replaced, never changed, so a rerun leaves it.
 */
async function seedShop(tx: Tx, tenantId: string, shop: SeedShop) {
  const { credentials, ...seller } = shop
  await tx
    .insert(shopSellers)
    .values({ tenantId, ...seller })
    .onConflictDoUpdate({ target: shopSellers.tenantId, set: seller })

  // Its real account and its test account, each of the fake provider
  // (docs/specs/0023-test-a-shop-with-a-test-account.md, T1).
  await seedProviderAccount(tx, tenantId, 'live', credentials)
  await seedProviderAccount(tx, tenantId, 'test', { account: `${credentials.account}-test` })
}

/** An account of the fake provider in `mode`, ready to sell; one that opens to them is kept. */
async function seedProviderAccount(
  tx: Tx,
  tenantId: string,
  mode: 'live' | 'test',
  credentials: SeedShop['credentials'],
) {
  const [account] = await tx
    .select({
      provider: paymentProviderAccounts.provider,
      credentials: paymentProviderAccounts.credentials,
      readyAt: paymentProviderAccounts.readyAt,
      activationConfirmedAt: paymentProviderAccounts.activationConfirmedAt,
    })
    .from(paymentProviderAccounts)
    .where(
      and(eq(paymentProviderAccounts.tenantId, tenantId), eq(paymentProviderAccounts.mode, mode)),
    )
  const wanted = JSON.stringify(credentials)
  const sealedFor = providerAccountOf(tenantId, 'fake', mode)
  const opens = (sealed: string) => {
    try {
      return open(credentialsKey, sealed, sealedFor) === wanted
    } catch {
      // Sealed with another key or for another account, or not sealed at all.
      return false
    }
  }
  if (
    account?.provider === 'fake' &&
    account.readyAt &&
    account.activationConfirmedAt &&
    opens(account.credentials)
  ) {
    return
  }
  await tx
    .delete(paymentProviderAccounts)
    .where(
      and(eq(paymentProviderAccounts.tenantId, tenantId), eq(paymentProviderAccounts.mode, mode)),
    )
  await tx.insert(paymentProviderAccounts).values({
    tenantId,
    mode,
    provider: 'fake',
    credentials: seal(credentialsKey, wanted, sealedFor),
    readyAt: new Date(),
    // The fake provider asks no confirmation that it activated the account.
    activationConfirmedAt: new Date(),
  })
}

/**
 * The shop of a demo edition: its documents, each with one version, its consents in their order,
 * and whether it is open. A document is identified by its kind within a seeded edition, a consent
 * by its sentence. Answers the files the bucket is to hold.
 */
async function seedEditionShop(
  tx: Tx,
  tenantId: string,
  editionId: string,
  shop: SeedEditionShop,
): Promise<PendingObject[]> {
  const objects: PendingObject[] = []
  const documentIds = new Map<DocumentKind, string>()
  for (const document of shop.documents) {
    const [existing] = await tx
      .select({ id: editionDocuments.id })
      .from(editionDocuments)
      .where(
        and(eq(editionDocuments.editionId, editionId), eq(editionDocuments.kind, document.kind)),
      )
    const [saved] = existing
      ? await tx
          .update(editionDocuments)
          .set({ title: document.title, hiddenAt: null })
          .where(eq(editionDocuments.id, existing.id))
          .returning({ id: editionDocuments.id })
      : await tx
          .insert(editionDocuments)
          .values({ tenantId, editionId, kind: document.kind, title: document.title })
          .returning({ id: editionDocuments.id })
    const documentId = saved!.id
    documentIds.set(document.kind, documentId)

    const bytes = demoPdf(document.title, document.lines)
    const file = {
      contentType: 'application/pdf',
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      name: `${document.title}.pdf`,
    }
    const [version] = await tx
      .select({ fileId: editionDocumentVersions.fileId })
      .from(editionDocumentVersions)
      .where(
        and(
          eq(editionDocumentVersions.documentId, documentId),
          eq(editionDocumentVersions.number, 1),
        ),
      )
    let fileId = version?.fileId
    if (fileId) {
      // The seed owns its demo files: a text changed since the last run is the file's new bytes.
      await tx.update(uploadedFiles).set(file).where(eq(uploadedFiles.id, fileId))
    } else {
      const [kept] = await tx
        .insert(uploadedFiles)
        .values({ tenantId, editionId, kind: DOCUMENT_FILE_KIND, ...file })
        .returning({ id: uploadedFiles.id })
      fileId = kept!.id
      await tx
        .insert(editionDocumentVersions)
        .values({ tenantId, editionId, documentId, number: 1, fileId })
    }
    objects.push({ key: fileObjectKey(tenantId, fileId), bytes, type: 'application/pdf' })
  }

  for (const [index, consent] of shop.consents.entries()) {
    const values = {
      documentId: consent.document ? documentIds.get(consent.document)! : null,
      isRequired: consent.isRequired,
      position: index + 1,
      hiddenAt: null,
    }
    const [existing] = await tx
      .select({ id: editionConsents.id })
      .from(editionConsents)
      .where(and(eq(editionConsents.editionId, editionId), eq(editionConsents.text, consent.text)))
    if (existing) {
      await tx.update(editionConsents).set(values).where(eq(editionConsents.id, existing.id))
    } else {
      await tx
        .insert(editionConsents)
        .values({ tenantId, editionId, text: consent.text, ...values })
    }
  }

  // An open shop keeps the moment it was opened at. A shop an org is testing stays in test mode:
  // opening it would end the testing, which deletes its test orders
  // (docs/specs/0023-test-a-shop-with-a-test-account.md, S2).
  const linkPreviewDescription = shop.linkPreviewDescription ?? null
  await tx
    .insert(editionShops)
    .values({
      tenantId,
      editionId,
      openedAt: shop.open ? new Date() : null,
      linkPreviewDescription,
    })
    .onConflictDoUpdate({
      target: editionShops.editionId,
      set: {
        openedAt: shop.open
          ? sql`case when ${editionShops.testingSince} is null then coalesce(${editionShops.openedAt}, now()) end`
          : null,
        linkPreviewDescription,
      },
    })
  return objects
}

/** Midnight UTC of the day `days` from the run, so that two runs of a day agree. */
const dayFromNow = (days: Days) => new Date((Math.floor(Date.now() / DAY) + days) * DAY)

/**
 * The catalog of a demo edition. A ticket type, an add-on, an item and a custom field are
 * identified by their name within a seeded edition, an axis by its name within its item, a value
 * by its label, a variant by its values: their rows stay across runs, so what points at them later
 * still does. The lists that travel with a ticket type are written anew each run. Answers the size
 * charts the bucket is to hold.
 */
/**
 * The partners of a demo edition, set again as the list says: a section and a partner have no
 * natural key, so their names identify them within the edition. One an org added stays, after
 * the demo ones.
 */
async function seedPartners(
  tx: Tx,
  tenantId: string,
  editionId: string,
  sections: SeedPartnerSection[],
) {
  const at = { tenantId, editionId }
  // The demo sections and partners take the first places; what an org added moves after them, so
  // no two rows share a place on the way.
  await tx
    .update(partnerSections)
    .set({ position: sql`${partnerSections.position} + 1000` })
    .where(eq(partnerSections.editionId, editionId))
  await tx
    .update(partners)
    .set({ position: sql`${partners.position} + 1000` })
    .where(eq(partners.editionId, editionId))
  for (const [index, section] of sections.entries()) {
    const [existing] = await tx
      .select({ id: partnerSections.id })
      .from(partnerSections)
      .where(and(eq(partnerSections.editionId, editionId), eq(partnerSections.name, section.name)))
    const [saved] = existing
      ? await tx
          .update(partnerSections)
          .set({ position: index + 1 })
          .where(eq(partnerSections.id, existing.id))
          .returning({ id: partnerSections.id })
      : await tx
          .insert(partnerSections)
          .values({ ...at, name: section.name, position: index + 1 })
          .returning({ id: partnerSections.id })
    for (const [place, partner] of section.partners.entries()) {
      const [held] = await tx
        .select({ id: partners.id, hiddenAt: partners.hiddenAt })
        .from(partners)
        .where(and(eq(partners.editionId, editionId), eq(partners.name, partner.name)))
      const values = {
        sectionId: saved!.id,
        size: partner.size ?? 'medium',
        url: partner.url ?? null,
        description: partner.description ?? null,
        position: place + 1,
        hiddenAt: partner.hidden ? (held?.hiddenAt ?? new Date()) : null,
      }
      if (held) await tx.update(partners).set(values).where(eq(partners.id, held.id))
      else await tx.insert(partners).values({ ...at, name: partner.name, ...values })
    }
  }
  await closeGaps(tx, editionId)
}

/**
 * The questions of a demo edition, set again as the list says: a question has no natural key, so
 * its wording identifies it within the edition. One an org added stays, after the demo ones.
 */
async function seedQuestions(
  tx: Tx,
  tenantId: string,
  editionId: string,
  questions: SeedQuestion[],
) {
  // The demo questions take the first places; what an org added moves after them, so no two rows
  // share a place on the way.
  await tx
    .update(editionQuestions)
    .set({ position: sql`${editionQuestions.position} + 1000` })
    .where(eq(editionQuestions.editionId, editionId))
  for (const [place, question] of questions.entries()) {
    const [held] = await tx
      .select({ id: editionQuestions.id, hiddenAt: editionQuestions.hiddenAt })
      .from(editionQuestions)
      .where(
        and(
          eq(editionQuestions.editionId, editionId),
          eq(editionQuestions.question, question.question),
        ),
      )
    const values = {
      answer: question.answer,
      position: place + 1,
      hiddenAt: question.hidden ? (held?.hiddenAt ?? new Date()) : null,
    }
    if (held) {
      await tx.update(editionQuestions).set(values).where(eq(editionQuestions.id, held.id))
    } else {
      await tx
        .insert(editionQuestions)
        .values({ tenantId, editionId, question: question.question, ...values })
    }
  }
  await tx.execute(sql`
    update edition_questions q set position = o.place
    from (
      select id, row_number() over (order by position) as place
      from edition_questions where edition_id = ${editionId}
    ) o
    where q.id = o.id and q.position <> o.place
  `)
}

/**
 * The travel options of a demo edition, set again as the list says: a travel option has no natural
 * key, so its name identifies it within the edition. One an org added stays, after the demo ones.
 */
async function seedTravelOptions(
  tx: Tx,
  tenantId: string,
  editionId: string,
  travelOptions: SeedTravelOption[],
) {
  // The demo entries take the first places; what an org added moves after them, so no two rows
  // share a place on the way.
  await tx
    .update(editionTravelOptions)
    .set({ position: sql`${editionTravelOptions.position} + 1000` })
    .where(eq(editionTravelOptions.editionId, editionId))
  for (const [place, option] of travelOptions.entries()) {
    const [held] = await tx
      .select({ id: editionTravelOptions.id })
      .from(editionTravelOptions)
      .where(
        and(
          eq(editionTravelOptions.editionId, editionId),
          eq(editionTravelOptions.name, option.name),
        ),
      )
    const values = {
      kind: option.kind,
      lines: option.lines ?? [],
      walkMinutes: option.walkMinutes ?? null,
      description: option.description ?? null,
      latitude: option.point?.[0] ?? null,
      longitude: option.point?.[1] ?? null,
      position: place + 1,
    }
    if (held) {
      await tx.update(editionTravelOptions).set(values).where(eq(editionTravelOptions.id, held.id))
    } else {
      await tx
        .insert(editionTravelOptions)
        .values({ tenantId, editionId, name: option.name, ...values })
    }
  }
  await tx.execute(sql`
    update edition_travel_options o set position = n.place
    from (
      select id, row_number() over (order by position) as place
      from edition_travel_options where edition_id = ${editionId}
    ) n
    where o.id = n.id and o.position <> n.place
  `)
}

/** The spots of a demo edition, set again as the list says, by their names, as travel options are. */
async function seedSpots(tx: Tx, tenantId: string, editionId: string, spots: SeedSpot[]) {
  await tx
    .update(editionSpots)
    .set({ position: sql`${editionSpots.position} + 1000` })
    .where(eq(editionSpots.editionId, editionId))
  for (const [place, spot] of spots.entries()) {
    const [held] = await tx
      .select({ id: editionSpots.id })
      .from(editionSpots)
      .where(and(eq(editionSpots.editionId, editionId), eq(editionSpots.name, spot.name)))
    const values = {
      kind: spot.kind,
      description: spot.description ?? null,
      openingHours: spot.openingHours ?? null,
      latitude: spot.point[0],
      longitude: spot.point[1],
      position: place + 1,
    }
    if (held) {
      await tx.update(editionSpots).set(values).where(eq(editionSpots.id, held.id))
    } else {
      await tx.insert(editionSpots).values({ tenantId, editionId, name: spot.name, ...values })
    }
  }
  await tx.execute(sql`
    update edition_spots s set position = n.place
    from (
      select id, row_number() over (order by position) as place
      from edition_spots where edition_id = ${editionId}
    ) n
    where s.id = n.id and s.position <> n.place
  `)
}

/** Numbers the sections of an edition and the partners of each section from one, in order. */
async function closeGaps(tx: Tx, editionId: string) {
  await tx.execute(sql`
    update partner_sections s set position = o.place
    from (
      select id, row_number() over (order by position) as place
      from partner_sections where edition_id = ${editionId}
    ) o
    where s.id = o.id and s.position <> o.place
  `)
  await tx.execute(sql`
    update partners p set position = o.place
    from (
      select id, row_number() over (partition by section_id order by position) as place
      from partners where edition_id = ${editionId}
    ) o
    where p.id = o.id and p.position <> o.place
  `)
}

async function seedCatalog(
  tx: Tx,
  tenantId: string,
  editionId: string,
  edition: Pick<SeedEdition, 'startsAt' | 'endsAt'>,
  catalog: SeedCatalog,
): Promise<PendingObject[]> {
  const objects: PendingObject[] = []
  const at = { tenantId, editionId }

  await tx
    .update(editionShops)
    .set({
      ...catalog.ageBands,
      guardianConsentFormUrl: catalog.guardianConsentFormUrl,
      merchPreorderDeadline: new Date(
        edition.startsAt.getTime() - catalog.preorderEndsDaysBefore * DAY,
      ),
      merchOnlyEnabled: catalog.merchOnly,
      salesClosedMessage: catalog.salesClosedMessage,
      pickupInformation: catalog.pickupInformation,
      openingHours: catalog.openingHours,
      reminderDaysBefore: catalog.reminderDaysBefore,
    })
    .where(eq(editionShops.editionId, editionId))

  // A band with something set has a row; one the catalog no longer sets loses it.
  const setBands = Object.keys(catalog.ageBandSettings) as AgeBand[]
  await tx
    .delete(editionAgeBands)
    .where(
      and(
        eq(editionAgeBands.editionId, editionId),
        setBands.length > 0 ? notInArray(editionAgeBands.band, setBands) : undefined,
      ),
    )
  for (const band of setBands) {
    const values = {
      blocked: catalog.ageBandSettings[band]!.blocked,
      message: catalog.ageBandSettings[band]!.message,
    }
    await tx
      .insert(editionAgeBands)
      .values({ ...at, band, ...values })
      .onConflictDoUpdate({
        target: [editionAgeBands.editionId, editionAgeBands.band],
        set: values,
      })
  }

  for (const [index, field] of catalog.customFields.entries()) {
    const values = { isRequired: field.isRequired, position: index + 1, hiddenAt: null }
    const [existing] = await tx
      .select({ id: editionCustomFields.id })
      .from(editionCustomFields)
      .where(
        and(
          eq(editionCustomFields.editionId, editionId),
          eq(editionCustomFields.label, field.label),
        ),
      )
    if (existing) {
      await tx
        .update(editionCustomFields)
        .set(values)
        .where(eq(editionCustomFields.id, existing.id))
    } else {
      await tx.insert(editionCustomFields).values({ ...at, label: field.label, ...values })
    }
  }

  const addOnIds = new Map<string, string>()
  for (const [index, addOn] of catalog.addOns.entries()) {
    const values = {
      description: addOn.description,
      amountMinor: addOn.amountMinor,
      kind: addOn.kind,
      capacity: addOn.capacity ?? null,
      placesLeftThreshold: addOn.placesLeftThreshold ?? null,
      position: index + 1,
      hiddenAt: null,
    }
    const [existing] = await tx
      .select({ id: addOns.id })
      .from(addOns)
      .where(and(eq(addOns.editionId, editionId), eq(addOns.name, addOn.name)))
    const [saved] = existing
      ? await tx
          .update(addOns)
          .set(values)
          .where(eq(addOns.id, existing.id))
          .returning({ id: addOns.id })
      : await tx
          .insert(addOns)
          .values({ ...at, name: addOn.name, ...values })
          .returning({ id: addOns.id })
    addOnIds.set(addOn.name, saved!.id)
    if (addOn.picture) {
      const [held] = await tx
        .select({
          fileId: addOnPictures.fileId,
          sha256: uploadedFiles.sha256,
          name: uploadedFiles.name,
        })
        .from(addOnPictures)
        .innerJoin(uploadedFiles, eq(uploadedFiles.id, addOnPictures.fileId))
        .where(eq(addOnPictures.addOnId, saved!.id))
      // A picture an org put in place of the demo one is the org's, and stays.
      if (!held || held.name === `${addOn.name}.png`) {
        const kept = await keepPicture(
          tx,
          at,
          ADD_ON_PICTURE_FILE_KIND,
          { name: addOn.name, ...addOn.picture },
          held,
        )
        if (!held) {
          await tx.insert(addOnPictures).values({ ...at, addOnId: saved!.id, fileId: kept.fileId })
        }
        objects.push(kept.object)
      }
    }
  }

  const itemIds = new Map<string, string>()
  for (const [index, item] of catalog.items.entries()) {
    const values = {
      description: item.description,
      amountMinor: item.amountMinor,
      perOrderLimit: item.perOrderLimit,
      picturesIllustrative: item.picturesIllustrative ?? false,
      position: index + 1,
      hiddenAt: null,
    }
    const [existing] = await tx
      .select({ id: merchandiseItems.id })
      .from(merchandiseItems)
      .where(and(eq(merchandiseItems.editionId, editionId), eq(merchandiseItems.name, item.name)))
    const [saved] = existing
      ? await tx
          .update(merchandiseItems)
          .set(values)
          .where(eq(merchandiseItems.id, existing.id))
          .returning({ id: merchandiseItems.id })
      : await tx
          .insert(merchandiseItems)
          .values({ ...at, name: item.name, ...values })
          .returning({ id: merchandiseItems.id })
    itemIds.set(item.name, saved!.id)
    objects.push(...(await seedItemPictures(tx, { ...at, merchandiseItemId: saved!.id }, item)))
    objects.push(...(await seedVariants(tx, { ...at, merchandiseItemId: saved!.id }, item)))
  }

  for (const [index, type] of catalog.ticketTypes.entries()) {
    const values = {
      shortDescription: type.shortDescription,
      longDescription: type.longDescription,
      notice: type.notice?.text ?? '',
      noticeKind: type.notice?.kind ?? 'info',
      capacity: type.capacity ?? null,
      saleStartsAt: dayFromNow(-90),
      saleEndsAt: edition.endsAt,
      allowsChild: type.ageBands.includes('child'),
      allowsTeen: type.ageBands.includes('teen'),
      allowsAdult: type.ageBands.includes('adult'),
      allowsSenior: type.ageBands.includes('senior'),
      discountsExcluded: type.discountsExcluded ?? false,
      shownOutsideSaleWindow: true,
      position: index + 1,
      hiddenAt: null,
    }
    const [existing] = await tx
      .select({ id: ticketTypes.id })
      .from(ticketTypes)
      .where(and(eq(ticketTypes.editionId, editionId), eq(ticketTypes.name, type.name)))
    const [saved] = existing
      ? await tx
          .update(ticketTypes)
          .set(values)
          .where(eq(ticketTypes.id, existing.id))
          .returning({ id: ticketTypes.id })
      : await tx
          .insert(ticketTypes)
          .values({ ...at, name: type.name, ...values })
          .returning({ id: ticketTypes.id })
    const of = { ...at, ticketTypeId: saved!.id }

    await tx.delete(ticketTypePriceTiers).where(eq(ticketTypePriceTiers.ticketTypeId, saved!.id))
    await tx.insert(ticketTypePriceTiers).values(
      type.tiers.map((tier) => ({
        ...of,
        amountMinor: tier.amountMinor,
        startsAt: dayFromNow(tier.from),
        endsAt: tier.until === 'end' ? edition.endsAt : dayFromNow(tier.until),
      })),
    )
    await tx
      .delete(ticketTypeSupporterPrices)
      .where(eq(ticketTypeSupporterPrices.ticketTypeId, saved!.id))
    if (type.supporterPrices?.length) {
      await tx
        .insert(ticketTypeSupporterPrices)
        .values(type.supporterPrices.map((amountMinor) => ({ ...of, amountMinor })))
    }
    await tx.delete(ticketTypePerks).where(eq(ticketTypePerks.ticketTypeId, saved!.id))
    await tx
      .insert(ticketTypePerks)
      .values(type.perks.map((name, place) => ({ ...of, name, position: place + 1 })))
    await tx.delete(ticketTypeAddOns).where(eq(ticketTypeAddOns.ticketTypeId, saved!.id))
    if (type.addOns?.length) {
      await tx
        .insert(ticketTypeAddOns)
        .values(type.addOns.map((name) => ({ ...of, addOnId: addOnIds.get(name)! })))
    }
    await tx
      .delete(ticketTypeMerchandiseItems)
      .where(eq(ticketTypeMerchandiseItems.ticketTypeId, saved!.id))
    if (type.items?.length) {
      await tx
        .insert(ticketTypeMerchandiseItems)
        .values(type.items.map((name) => ({ ...of, merchandiseItemId: itemIds.get(name)! })))
    }
  }
  return objects
}

/**
 * The axes, values, size charts and variants of a demo item. A variant is found by its values,
 * so its row stays across runs; one the list no longer names goes.
 */
/** A QR code's text, as the API draws one: 160 random bits in capitals and digits. */
const demoQrCode = () =>
  Array.from(randomBytes(32), (byte) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[byte % 32]).join('')

/**
 * A demo order, placed once: one the seed finds by its number stays as a demo left it. Its lines
 * take their prices from the catalog as it stands, and its total is their sum.
 */
/**
 * A discount code of a demo edition with what it applies to, valid for ten years around now. One
 * that is there already stays as the demo left it.
 */
async function seedDiscountCode(
  tx: Tx,
  tenantId: string,
  editionId: string,
  code: SeedDiscountCode,
) {
  const [existing] = await tx
    .select({ id: discountCodes.id })
    .from(discountCodes)
    .where(and(eq(discountCodes.editionId, editionId), eq(discountCodes.code, code.code)))
  if (existing) return
  const at = { tenantId, editionId }
  const [row] = await tx
    .insert(discountCodes)
    .values({
      ...at,
      code: code.code,
      kind: code.percent ? 'percent' : 'amount',
      percent: code.percent ?? null,
      amountMinor: code.amountMinor ?? null,
      usageLimit: code.usageLimit ?? null,
      validFrom: new Date(Date.now() - 365 * DAY),
      validUntil: new Date(Date.now() + 3650 * DAY),
    })
    .returning({ id: discountCodes.id })
  const discountCodeId = row!.id
  for (const name of code.ticketTypes ?? []) {
    const [type] = await tx
      .select({ id: ticketTypes.id })
      .from(ticketTypes)
      .where(and(eq(ticketTypes.editionId, editionId), eq(ticketTypes.name, name)))
    if (!type) throw new Error(`No demo ticket type ${name}`)
    await tx
      .insert(discountCodeTicketTypes)
      .values({ ...at, discountCodeId, ticketTypeId: type.id })
  }
  for (const name of code.items ?? []) {
    const [item] = await tx
      .select({ id: merchandiseItems.id })
      .from(merchandiseItems)
      .where(and(eq(merchandiseItems.editionId, editionId), eq(merchandiseItems.name, name)))
    if (!item) throw new Error(`No demo merchandise item ${name}`)
    await tx
      .insert(discountCodeMerchandiseItems)
      .values({ ...at, discountCodeId, merchandiseItemId: item.id })
  }
}

/**
 * The order link of a demo order, under a token the demo knows: the tokens of real links are
 * random, and only their hashes are kept. Made once; one that is there stays.
 */
async function seedOrderLink(
  tx: Tx,
  of: { tenantId: string; editionId: string; orderId: string },
  order: SeedOrder,
) {
  if (!order.link) return
  await tx
    .insert(orderLinks)
    .values({
      ...of,
      tokenHash: createHash('sha256').update(`demo-order-link-${order.number}`).digest('hex'),
      expiresAt: new Date(Date.now() + (order.link === 'valid' ? 3650 : -1) * DAY),
    })
    .onConflictDoNothing({ target: orderLinks.tokenHash })
}

/**
 * What a demo email said, as the outbox keeps the text of one it sent: without the QR code and
 * the token of the order link, which only its recipient sees. The seed sends nothing, so the text
 * is a short one of its own, after the wording of the real email in Polish, the language of every
 * demo account.
 */
function demoEmailText(
  kind: (typeof orderEmails.kind.enumValues)[number],
  { number, conventionName }: { number: string; conventionName: string },
): { subject: string; body: string } {
  const handedOver = [
    'TWÓJ KOD QR',
    `Kod QR zamówienia ${number}: […]`,
    'Zobacz zamówienie: https://portal.example/order#[…]',
  ]
  const said = (subject: string, ...paragraphs: string[]) => ({
    subject,
    body: [...paragraphs, 'OPOS'].join('\n\n'),
  })
  switch (kind) {
    case 'order-confirmation':
      return said(
        `Twoje zamówienie ${number} w sklepie konwentu ${conventionName} jest opłacone`,
        `Dziękujemy. Twoje zamówienie ${number} w sklepie konwentu ${conventionName} jest opłacone.`,
        ...handedOver,
      )
    case 'order-email-changed':
      return said(
        `Twoje zamówienie ${number} w sklepie konwentu ${conventionName} jest teraz przypisane do tego adresu e-mail`,
        `Organizator konwentu ${conventionName} przeniósł zamówienie ${number} na ten adres e-mail.`,
        ...handedOver,
      )
    case 'order-expired':
      return said(
        `Twoje zamówienie ${number} w sklepie konwentu ${conventionName} wygasło`,
        `Twoje zamówienie ${number} w sklepie konwentu ${conventionName} nie zostało opłacone na czas i wygasło. Nie pobrano żadnych pieniędzy.`,
      )
    case 'payment-under-review':
      return said(
        `Twoja płatność za zamówienie ${number} jest wyjaśniana`,
        `Twoja płatność za zamówienie ${number} w sklepie konwentu ${conventionName} dotarła, ale nie udało się nią potwierdzić zamówienia, więc musi je sprawdzić organizator.`,
        `Organizator konwentu ${conventionName} skontaktuje się z tobą. Nie musisz płacić ponownie.`,
      )
    case 'payment-not-needed':
      return said(
        `Wpłynęła płatność, której twoje zamówienie ${number} nie potrzebuje`,
        `Do twojego zamówienia ${number} w sklepie konwentu ${conventionName} wpłynęła płatność, na którą zamówienie już nie czekało. Niczego w zamówieniu to nie zmienia.`,
      )
    default:
      throw new Error(`No demo text for the email ${kind}`)
  }
}

/**
 * Attaches a demo order to the demo account it is for, as it was placed, so that the account's
 * orders come in the order they were placed. An order attached to another account before moves
 * to this one.
 */
async function attachSeedOrder(
  tx: Tx,
  of: { tenantId: string; editionId: string; orderId: string },
  email: string,
  placedAt: Date,
) {
  // Read in this transaction: the seed's one connection is the transaction's.
  const [account] = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.email, email))
  if (!account) throw new Error(`Seed account ${email} is missing`)
  await tx
    .insert(orderAccounts)
    .values({ ...of, accountId: account.id, createdAt: placedAt })
    .onConflictDoUpdate({ target: orderAccounts.orderId, set: { accountId: account.id } })
}

async function seedOrder(
  tx: Tx,
  { conventionName, ...at }: { tenantId: string; editionId: string; conventionName: string },
  order: SeedOrder,
) {
  const { tenantId, editionId } = at
  const [existing] = await tx
    .select({ id: orders.id, placedAt: orders.placedAt })
    .from(orders)
    .where(and(eq(orders.tenantId, tenantId), eq(orders.number, order.number)))
  if (existing) {
    // The order stays as the demo left it; its link is one the demo can always open.
    await seedOrderLink(tx, { ...at, orderId: existing.id }, order)
    // One the demo has since put on an account, as an order with nothing to pay is, is attached
    // to it, and one the demo moved to another account, as a free ticket of an account that
    // holds one already, follows it with its email.
    if (order.account) {
      await attachSeedOrder(tx, { ...at, orderId: existing.id }, order.account, existing.placedAt)
      await tx
        .update(orders)
        .set({ email: order.email ?? null })
        .where(
          and(
            eq(orders.id, existing.id),
            sql`${orders.email} is distinct from ${order.email ?? null}`,
          ),
        )
    }
    // An email seeded before texts were kept says now what one of its kind says.
    for (const kind of order.emails ?? []) {
      await tx
        .update(orderEmails)
        .set(demoEmailText(kind, { number: order.number, conventionName }))
        .where(
          and(
            eq(orderEmails.orderId, existing.id),
            eq(orderEmails.kind, kind),
            isNotNull(orderEmails.sentAt),
            isNull(orderEmails.body),
          ),
        )
    }
    return
  }
  const placedAt = new Date(Date.now() - order.placedDaysAgo * DAY - HOUR)
  const settledAt = new Date(placedAt.getTime() + 5 * 60 * 1000)
  // Marked in the panel, so by no scanner.
  const handedOut = (name: string) =>
    order.handedOut?.includes(name) ? { handedOutAt: new Date(settledAt.getTime() + DAY) } : {}

  const lines: (typeof orderLines.$inferInsert)[] = []
  const line = (given: Partial<typeof orderLines.$inferInsert> & { unitAmountMinor: number }) => {
    // A complimentary order sells the same catalog for nothing.
    const values = order.manualReason === 'complimentary' ? { ...given, unitAmountMinor: 0 } : given
    const quantity = values.quantity ?? 1
    lines.push({
      ...at,
      orderId: '',
      kind: 'ticket',
      quantity,
      amountMinor: quantity * values.unitAmountMinor,
      ...values,
    })
  }
  if (order.ticketType) {
    const [type] = await tx
      .select({ id: ticketTypes.id, amountMinor: ticketTypePriceTiers.amountMinor })
      .from(ticketTypes)
      .innerJoin(ticketTypePriceTiers, eq(ticketTypePriceTiers.ticketTypeId, ticketTypes.id))
      .where(and(eq(ticketTypes.editionId, editionId), eq(ticketTypes.name, order.ticketType)))
      .orderBy(ticketTypePriceTiers.startsAt)
      .limit(1)
    if (!type) throw new Error(`No demo ticket type ${order.ticketType}`)
    line({
      kind: 'ticket',
      ticketTypeId: type.id,
      unitAmountMinor: type.amountMinor,
      ...handedOut(order.ticketType),
    })
  }
  for (const name of order.addOns ?? []) {
    const [addOn] = await tx
      .select({ id: addOns.id, amountMinor: addOns.amountMinor })
      .from(addOns)
      .where(and(eq(addOns.editionId, editionId), eq(addOns.name, name)))
    if (!addOn) throw new Error(`No demo add-on ${name}`)
    line({
      kind: 'add_on',
      addOnId: addOn.id,
      unitAmountMinor: addOn.amountMinor,
      ...handedOut(name),
    })
  }
  for (const wanted of order.items ?? []) {
    const [item] = await tx
      .select({ id: merchandiseItems.id, amountMinor: merchandiseItems.amountMinor })
      .from(merchandiseItems)
      .where(and(eq(merchandiseItems.editionId, editionId), eq(merchandiseItems.name, wanted.name)))
    if (!item) throw new Error(`No demo merchandise item ${wanted.name}`)
    const variants = await tx
      .select({ id: merchandiseVariants.id, label: merchandiseOptionValues.label })
      .from(merchandiseVariants)
      .leftJoin(
        merchandiseVariantValues,
        eq(merchandiseVariantValues.variantId, merchandiseVariants.id),
      )
      .leftJoin(
        merchandiseOptionValues,
        eq(merchandiseOptionValues.id, merchandiseVariantValues.optionValueId),
      )
      .where(eq(merchandiseVariants.merchandiseItemId, item.id))
    const values = [...(wanted.values ?? [])].sort().join('|')
    const variant = [...new Set(variants.map((row) => row.id))].find(
      (id) =>
        variants
          .filter((row) => row.id === id)
          .flatMap((row) => row.label ?? [])
          .sort()
          .join('|') === values,
    )
    if (!variant) throw new Error(`No demo variant of ${wanted.name}: ${values}`)
    line({
      kind: 'merchandise',
      merchandiseItemId: item.id,
      merchandiseVariantId: variant,
      quantity: wanted.quantity,
      unitAmountMinor: item.amountMinor,
      ...handedOut(wanted.name),
    })
  }
  // A ticket at a price of zero is free, and so is one a code takes whole off together with
  // whatever else it lowers (docs/PRODUCT.md, Checkout and orders).
  const ticket = lines.find((held) => held.kind === 'ticket')
  let freeTicket = !order.manualReason && ticket?.amountMinor === 0
  // A discount code lowers the lines it applies to together, as one line of the order.
  let discountCodeId: string | null = null
  if (order.discountCode) {
    const [code] = await tx
      .select()
      .from(discountCodes)
      .where(
        and(eq(discountCodes.editionId, editionId), eq(discountCodes.code, order.discountCode)),
      )
    if (!code) throw new Error(`No demo discount code ${order.discountCode}`)
    const types = await tx
      .select({ id: discountCodeTicketTypes.ticketTypeId })
      .from(discountCodeTicketTypes)
      .where(eq(discountCodeTicketTypes.discountCodeId, code.id))
    const items = await tx
      .select({ id: discountCodeMerchandiseItems.merchandiseItemId })
      .from(discountCodeMerchandiseItems)
      .where(eq(discountCodeMerchandiseItems.discountCodeId, code.id))
    const loweredLines = lines.filter(
      (held) =>
        types.some((type) => type.id === held.ticketTypeId) ||
        items.some((item) => item.id === held.merchandiseItemId),
    )
    const lowered = loweredLines.reduce((sum, held) => sum + held.amountMinor, 0)
    const off = code.percent
      ? Math.floor((lowered * code.percent + 50) / 100)
      : Math.min(code.amountMinor ?? 0, lowered)
    if (!order.manualReason && ticket && loweredLines.includes(ticket) && off === lowered) {
      freeTicket = true
    }
    discountCodeId = code.id
    line({ kind: 'discount', unitAmountMinor: -off })
  }
  const totalMinor = lines.reduce((sum, { amountMinor }) => sum + amountMinor, 0)

  // The order a "Buy more" order was started from, with the QR code it carries.
  let extended: { id: string; qrCodeId: string } | null = null
  if (order.extends) {
    const [row] = await tx
      .select({ id: orders.id, qrCodeId: orderQrCodeOrders.qrCodeId })
      .from(orders)
      .innerJoin(orderQrCodeOrders, eq(orderQrCodeOrders.orderId, orders.id))
      .where(and(eq(orders.tenantId, tenantId), eq(orders.number, order.extends)))
    if (!row) throw new Error(`No paid demo order ${order.extends} to extend`)
    extended = row
  }

  const paid = ['paid', 'paid-manual', 'canceled'].includes(order.status)
  const [placed] = await tx
    .insert(orders)
    .values({
      ...at,
      number: order.number,
      status: order.status,
      email: order.email ?? null,
      holderName: order.holderName,
      ageBand: order.ageBand,
      totalMinor,
      // What each status holds of stock and capacity.
      holds: ['awaiting-payment', 'paid', 'paid-manual', 'needs-review'].includes(order.status),
      // The one awaiting payment keeps doing so while the demo stands: its hold ends in ten years.
      holdEndsAt:
        order.status === 'awaiting-payment'
          ? new Date(Date.now() + 3650 * DAY)
          : order.status === 'expired'
            ? new Date(placedAt.getTime() + 30 * 60 * 1000)
            : null,
      placedAt,
      paidAt: paid ? settledAt : null,
      guardianConsentAcknowledgedAt: order.ageBand === 'teen' ? placedAt : null,
      providerConsentAcceptedAt: order.email ? placedAt : null,
      // Nobody holds the token of a demo order: its result page opens for no one.
      resultTokenHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      manualReason: order.manualReason ?? null,
      note: order.note ?? null,
      discountCodeId,
      freeTicket,
      extendsOrderId: extended?.id ?? null,
    })
    .returning({ id: orders.id })
  const orderId = placed!.id
  const of = { ...at, orderId }
  await tx.insert(orderLines).values(lines.map((values) => ({ ...values, orderId })))

  // What a buyer answers and accepts with an order; a manual order has neither.
  if (order.email) {
    if (order.ticketType) {
      // Each demo ticket holder answered the edition's first field, required or not, so the
      // order's page, the sales and the exports have answers to show.
      const fields = await tx
        .select({ id: editionCustomFields.id })
        .from(editionCustomFields)
        .where(eq(editionCustomFields.editionId, editionId))
        .orderBy(editionCustomFields.position)
        .limit(1)
      if (fields.length > 0) {
        await tx
          .insert(orderCustomFieldAnswers)
          .values(fields.map((field) => ({ ...of, customFieldId: field.id, answer: 'Poznań' })))
      }
    }
    const consents = await tx
      .select({
        id: editionConsents.id,
        // The version in force of the document the consent links, named in full: a column of
        // the outer table is written here without its table.
        versionId: sql<string | null>`(
          select v.id from edition_document_versions v
          where v.document_id = edition_consents.document_id
          order by v.number desc limit 1
        )`,
      })
      .from(editionConsents)
      .where(and(eq(editionConsents.editionId, editionId), eq(editionConsents.isRequired, true)))
    if (consents.length > 0) {
      await tx.insert(orderConsents).values(
        consents.map((consent) => ({
          ...of,
          consentId: consent.id,
          documentVersionId: consent.versionId,
          acceptedAt: placedAt,
        })),
      )
    }
  }

  if (order.account) await attachSeedOrder(tx, of, order.account, placedAt)

  // A paid order of the shop has one QR code, sealed for its own row. One whose email changed
  // had another before, kept as replaced.
  if (order.status === 'paid') {
    const code = async (replacedAt: Date | null) => {
      const id = randomUUID()
      const text = demoQrCode()
      await tx.insert(orderQrCodes).values({
        ...at,
        id,
        codeHash: createHash('sha256').update(text).digest('hex'),
        code: seal(credentialsKey, text, orderQrCodeOf(tenantId, id)),
        replacedAt,
      })
      return id
    }
    if (order.emailChanged) await code(settledAt)
    // What was bought with "Buy more" joins the QR code of the order it extends.
    await tx
      .insert(orderQrCodeOrders)
      .values({ ...of, qrCodeId: extended?.qrCodeId ?? (await code(null)) })
  }

  await seedOrderLink(tx, of, order)

  for (const [index, attempt] of (order.attempts ?? []).entries()) {
    const confirmed = attempt.status === 'paid' || attempt.status === 'refused'
    const reference = confirmed ? `FAKE-DEMO-${order.number}-${index + 1}` : null
    await tx.insert(paymentAttempts).values({
      ...of,
      provider: 'fake',
      status: attempt.status,
      amountMinor: totalMinor,
      paidAmountMinor: confirmed ? (attempt.paidAmountMinor ?? totalMinor) : null,
      paidAt: confirmed ? settledAt : null,
      confirmedAt: confirmed ? settledAt : null,
      moneyWith: attempt.status === 'paid' ? 'convention' : confirmed ? 'buyer' : null,
      // The demo orders in review and declined went there by their one payment.
      sentToReview:
        attempt.status === 'paid' &&
        (order.status === 'needs-review' || order.status === 'declined'),
      providerReference: reference,
      information: reference ? { transaction: reference } : null,
      failureReason: attempt.failureReason ?? null,
      failureCode: attempt.failureReason ?? null,
      failureMessage: attempt.failureReason
        ? `The fake provider reports ${attempt.failureReason}`
        : null,
      // In the order they were started.
      createdAt: new Date(placedAt.getTime() + (index + 1) * 60 * 1000),
    })
  }

  if (order.email && order.emails) {
    await tx.insert(orderEmails).values(
      order.emails.map((kind) => ({
        ...of,
        kind,
        recipient: order.email!,
        queuedAt: settledAt,
        sentAt: settledAt,
        nextAttemptAt: settledAt,
        ...demoEmailText(kind, { number: order.number, conventionName }),
      })),
    )
  }
}

async function seedVariants(
  tx: Tx,
  of: { tenantId: string; editionId: string; merchandiseItemId: string },
  item: SeedMerchandise,
): Promise<PendingObject[]> {
  const objects: PendingObject[] = []
  const itemId = of.merchandiseItemId
  /** The value of a label, with its axis: a label is one value of one axis of the item. */
  const valueOf = new Map<string, { id: string; axisId: string }>()

  for (const [index, axis] of (item.axes ?? []).entries()) {
    const [existing] = await tx
      .select({ id: merchandiseOptionAxes.id })
      .from(merchandiseOptionAxes)
      .where(
        and(
          eq(merchandiseOptionAxes.merchandiseItemId, itemId),
          eq(merchandiseOptionAxes.name, axis.name),
        ),
      )
    const [saved] = existing
      ? await tx
          .update(merchandiseOptionAxes)
          .set({ position: index + 1 })
          .where(eq(merchandiseOptionAxes.id, existing.id))
          .returning({ id: merchandiseOptionAxes.id })
      : await tx
          .insert(merchandiseOptionAxes)
          .values({ ...of, name: axis.name, position: index + 1 })
          .returning({ id: merchandiseOptionAxes.id })
    const axisId = saved!.id

    for (const [place, label] of axis.values.entries()) {
      const [held] = await tx
        .select({ id: merchandiseOptionValues.id })
        .from(merchandiseOptionValues)
        .where(
          and(eq(merchandiseOptionValues.axisId, axisId), eq(merchandiseOptionValues.label, label)),
        )
      const [value] = held
        ? await tx
            .update(merchandiseOptionValues)
            .set({ position: place + 1 })
            .where(eq(merchandiseOptionValues.id, held.id))
            .returning({ id: merchandiseOptionValues.id })
        : await tx
            .insert(merchandiseOptionValues)
            .values({ ...of, axisId, label, position: place + 1 })
            .returning({ id: merchandiseOptionValues.id })
      valueOf.set(label, { id: value!.id, axisId })
      if (axis.sizeCharts) {
        objects.push(await seedSizeChart(tx, of, value!.id, label, place))
      }
    }
  }

  const stored = await tx
    .select({
      variantId: merchandiseVariants.id,
      valueId: merchandiseVariantValues.optionValueId,
    })
    .from(merchandiseVariants)
    .leftJoin(
      merchandiseVariantValues,
      eq(merchandiseVariantValues.variantId, merchandiseVariants.id),
    )
    .where(eq(merchandiseVariants.merchandiseItemId, itemId))
  const key = (valueIds: (string | null)[]) => valueIds.filter(Boolean).sort().join(' ')
  const variantByKey = new Map(
    [...Map.groupBy(stored, (row) => row.variantId)].map(([variantId, rows]) => [
      key(rows.map((row) => row.valueId)),
      variantId,
    ]),
  )
  // An item without axes is sold as its one variant.
  const wanted = item.variants ?? [{ values: [], stock: item.stock ?? 0 }]
  const kept = new Set<string>()
  for (const variant of wanted) {
    const values = variant.values.map((label) => valueOf.get(label)!)
    const existing = variantByKey.get(key(values.map((value) => value.id)))
    if (existing) {
      await tx
        .update(merchandiseVariants)
        .set({ stock: variant.stock, hiddenAt: null })
        .where(eq(merchandiseVariants.id, existing))
      kept.add(existing)
      continue
    }
    const [made] = await tx
      .insert(merchandiseVariants)
      .values({ ...of, stock: variant.stock })
      .returning({ id: merchandiseVariants.id })
    kept.add(made!.id)
    if (values.length > 0) {
      await tx.insert(merchandiseVariantValues).values(
        values.map((value) => ({
          ...of,
          variantId: made!.id,
          axisId: value.axisId,
          optionValueId: value.id,
        })),
      )
    }
  }
  await tx
    .delete(merchandiseVariants)
    .where(
      and(
        eq(merchandiseVariants.merchandiseItemId, itemId),
        notInArray(merchandiseVariants.id, [...kept]),
      ),
    )
  return objects
}

/**
 * The size chart of a value of a demo item: an empty table drawn by code, kept as the master the
 * API makes its sizes from. The table has a row more for each value, so each chart is its own
 * file.
 */
async function seedSizeChart(
  tx: Tx,
  of: { tenantId: string; editionId: string },
  valueId: string,
  label: string,
  index: number,
): Promise<PendingObject> {
  const chart = demoChart(4 + index, 4)
  const file = {
    contentType: 'image/png',
    size: chart.bytes.length,
    sha256: createHash('sha256').update(chart.bytes).digest('hex'),
    name: `Tabela rozmiarów – ${label}.png`,
    width: chart.width,
    height: chart.height,
  }
  const [held] = await tx
    .select({ fileId: merchandiseSizeCharts.fileId, sha256: uploadedFiles.sha256 })
    .from(merchandiseSizeCharts)
    .innerJoin(uploadedFiles, eq(uploadedFiles.id, merchandiseSizeCharts.fileId))
    .where(eq(merchandiseSizeCharts.optionValueId, valueId))
  let fileId = held?.fileId
  // The API keeps the sizes it made of a master: those of a master drawn anew go with it.
  const redrawn = held !== undefined && held.sha256 !== file.sha256
  if (fileId) {
    // The seed owns its demo files: a chart drawn anew since the last run is the file's new bytes.
    await tx.update(uploadedFiles).set(file).where(eq(uploadedFiles.id, fileId))
  } else {
    const [kept] = await tx
      .insert(uploadedFiles)
      .values({
        tenantId: of.tenantId,
        editionId: of.editionId,
        kind: SIZE_CHART_FILE_KIND,
        ...file,
      })
      .returning({ id: uploadedFiles.id })
    fileId = kept!.id
    await tx
      .insert(merchandiseSizeCharts)
      .values({ tenantId: of.tenantId, editionId: of.editionId, optionValueId: valueId, fileId })
  }
  const key = masterObjectKey(of.tenantId, fileId)
  return {
    key,
    bytes: chart.bytes,
    type: 'image/png',
    stale: redrawn ? CHART_SIZES.map((size) => key.replace(/master$/, size)) : [],
  }
}

/**
 * The pictures of a demo item, each found by the name of its file: one the item lacks is added
 * after those it has, and one an org added stays.
 */
async function seedItemPictures(
  tx: Tx,
  of: { tenantId: string; editionId: string; merchandiseItemId: string },
  item: SeedMerchandise,
): Promise<PendingObject[]> {
  const objects: PendingObject[] = []
  for (const picture of item.pictures ?? []) {
    const [held] = await tx
      .select({ fileId: merchandiseItemPictures.fileId, sha256: uploadedFiles.sha256 })
      .from(merchandiseItemPictures)
      .innerJoin(uploadedFiles, eq(uploadedFiles.id, merchandiseItemPictures.fileId))
      .where(
        and(
          eq(merchandiseItemPictures.merchandiseItemId, of.merchandiseItemId),
          eq(uploadedFiles.name, `${picture.name}.png`),
        ),
      )
    const kept = await keepPicture(tx, of, MERCHANDISE_PICTURE_FILE_KIND, picture, held)
    if (!held) {
      const [last] = await tx
        .select({ position: sql<number>`coalesce(max(${merchandiseItemPictures.position}), 0)` })
        .from(merchandiseItemPictures)
        .where(eq(merchandiseItemPictures.merchandiseItemId, of.merchandiseItemId))
      await tx
        .insert(merchandiseItemPictures)
        .values({ ...of, fileId: kept.fileId, position: last!.position + 1 })
    }
    objects.push(kept.object)
  }
  return objects
}

/**
 * The logo of a demo convention, drawn from its name. A logo an org put in place of the demo one
 * is the org's, and stays.
 */
async function seedLogo(
  tx: Tx,
  tenantId: string,
  name: string,
  size: SeedPictureSize,
): Promise<PendingObject[]> {
  const [held] = await tx
    .select({ fileId: tenantLogos.fileId, sha256: uploadedFiles.sha256, name: uploadedFiles.name })
    .from(tenantLogos)
    .innerJoin(uploadedFiles, eq(uploadedFiles.id, tenantLogos.fileId))
    .where(eq(tenantLogos.tenantId, tenantId))
  if (held && held.name !== `${name}.png`) return []
  const kept = await keepPicture(
    tx,
    { tenantId, editionId: null },
    LOGO_FILE_KIND,
    { name, ...size },
    held,
  )
  if (!held) await tx.insert(tenantLogos).values({ tenantId, fileId: kept.fileId })
  return [kept.object]
}

/**
 * A picture of a demo convention or of one of its editions, drawn by code from its name and kept
 * as the master the API makes its sizes from. The file a feature's row points at already gets the
 * bytes drawn now; without one, a file is kept for the row the caller adds.
 */
async function keepPicture(
  tx: Tx,
  at: { tenantId: string; editionId: string | null },
  kind: string,
  picture: SeedPicture,
  held: { fileId: string; sha256: string } | undefined,
): Promise<{ fileId: string; object: PendingObject }> {
  const drawn = demoPicture(picture.name, picture.width, picture.height)
  const file = {
    contentType: 'image/png',
    size: drawn.bytes.length,
    sha256: createHash('sha256').update(drawn.bytes).digest('hex'),
    name: `${picture.name}.png`,
    width: drawn.width,
    height: drawn.height,
  }
  let fileId = held?.fileId
  // The API keeps the sizes it made of a master: those of a master drawn anew go with it.
  const redrawn = held !== undefined && held.sha256 !== file.sha256
  if (fileId) {
    // The seed owns its demo files: a picture drawn anew since the last run is the file's new bytes.
    await tx.update(uploadedFiles).set(file).where(eq(uploadedFiles.id, fileId))
  } else {
    const [kept] = await tx
      .insert(uploadedFiles)
      .values({ ...at, kind, ...file })
      .returning({ id: uploadedFiles.id })
    fileId = kept!.id
  }
  const key = masterObjectKey(at.tenantId, fileId)
  return {
    fileId,
    object: {
      key,
      bytes: drawn.bytes,
      type: 'image/png',
      stale: redrawn ? PICTURE_SIZES.map((size) => key.replace(/master$/, size)) : [],
    },
  }
}

try {
  const seeded = SEEDS_ADMIN ? [...ACCOUNTS, ADMIN] : ACCOUNTS
  for (const account of seeded) await ensureAccount(account)
  await ensureTwoFactor(MFA_EMAIL)
  if (SEEDS_ADMIN) {
    await ensureTwoFactor(ADMIN.email)
    await ensureAdmin(ADMIN.email)
  }
  for (const tenant of TENANTS) await seedTenant(tenant)
  for (const profile of PROFILES) await seedProfile(profile)
  console.log(
    `Seeded ${TENANTS.length} tenants and ${seeded.length} accounts; password ${DEV_PASSWORD}.`,
  )
} finally {
  await db.$client.end()
}
