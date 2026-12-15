import { z } from 'zod'
import { tenantRoute, timestamp } from './common'
import { AGE_BANDS, type AgeBand } from './catalog'
import { type FileType, uploadedFileSchema } from './files'

// What an edition sets before it sells anything (docs/specs/0002-shop-setup.md): its shop, its
// legal documents with their versions, and its consents, behind the tickets permission of the
// edition.

/**
 * What opening the shop of an edition asks for: the convention's provider account ready to sell,
 * its seller's details complete, and a published version of the edition's shop terms and of its
 * privacy policy.
 */
export const SHOP_CONDITIONS = [
  'provider-account',
  'seller-details',
  'shop-terms',
  'privacy-policy',
] as const

export type ShopCondition = (typeof SHOP_CONDITIONS)[number]

/**
 * The ages that divide an edition's age bands, by a ticket holder's age on the edition's first
 * day: below the first a child, from it a teen, from the second an adult, and from the third, when
 * the edition sets one, a senior.
 */
export const ageBandsSchema = z.object({
  teenFromAge: z.number().int(),
  adultFromAge: z.number().int(),
  seniorFromAge: z.number().int().nullable(),
})

export type AgeBands = z.infer<typeof ageBandsSchema>

/**
 * What an edition says of an age band (docs/specs/0026-age-band-messages-and-blocks.md, A3 and
 * A4): the message checkout shows once the band is chosen, and whether the shop sells the band no
 * ticket. A blocked band has its message.
 */
export const ageBandSettingSchema = z.object({
  blocked: z.boolean(),
  message: z.string().nullable(),
})

export type AgeBandSetting = z.infer<typeof ageBandSettingSchema>

/** The setting of every age band: a band the edition set nothing for is not blocked, with no message. */
export const ageBandSettingsSchema = z.object({
  child: ageBandSettingSchema,
  teen: ageBandSettingSchema,
  adult: ageBandSettingSchema,
  senior: ageBandSettingSchema,
} satisfies Record<AgeBand, typeof ageBandSettingSchema>)

export type AgeBandSettings = z.infer<typeof ageBandSettingsSchema>

/** An org's change of one band's setting: a blocked band needs its message. */
const updateAgeBandSettingSchema = z
  .strictObject({
    blocked: z.boolean(),
    message: z.string().trim().min(1).max(1000).nullable(),
  })
  .refine((setting) => !setting.blocked || setting.message !== null, {
    path: ['message'],
    message: 'A blocked age band needs a message',
  })

/**
 * The shop of an edition: whether it is open, each condition of opening as met or missing, and
 * what the edition sets for its whole catalog (docs/specs/0003-catalog.md). The yes or no of a
 * condition is all it says of the convention's provider account and seller's details, which stay
 * behind the shop permission.
 */
export const editionShopSchema = z.object({
  open: z.boolean(),
  openedAt: timestamp.nullable(),
  /**
   * Whether the shop is in test mode, in which the edition's orgs order through the test account
   * and buyers do not (docs/specs/0023-test-a-shop-with-a-test-account.md, S1-S4).
   */
  testing: z.boolean(),
  testingSince: timestamp.nullable(),
  /** Whether the convention's test account is ready to sell: what starting a test needs. */
  testAccountReady: z.boolean(),
  /** How many test orders the shop holds: what ending the test or opening the shop deletes. */
  testOrders: z.number().int().nonnegative(),
  /** Null until the edition sets them. */
  ageBands: ageBandsSchema.nullable(),
  /** What the edition says of each age band. */
  ageBandSettings: ageBandSettingsSchema,
  /** The form a teen's guardian prints, when the edition gives one. */
  guardianConsentFormUrl: z.string().nullable(),
  /** Until it a variant may sell without a stock limit; after it, from an entered number alone. */
  merchPreorderDeadline: timestamp.nullable(),
  /** Whether the shop takes an order of merchandise without a ticket. */
  merchOnlyEnabled: z.boolean(),
  /** What the shop shows while nothing is on sale. */
  salesClosedMessage: z.string().nullable(),
  /** Where and when merchandise is handed over, as the page of an order tells its buyer. */
  pickupInformation: z.string().nullable(),
  /** When the edition is open, as its reminder tells a buyer. */
  openingHours: z.string().nullable(),
  /** How many days before the edition's first day its reminder goes out; null for none. */
  reminderDaysBefore: z.number().int().nullable(),
  /** When the reminder goes out: 9:00 on its day in the convention's time zone. */
  reminderDueAt: timestamp.nullable(),
  /** When it went out; it goes out once an edition. */
  reminderSentAt: timestamp.nullable(),
  conditions: z.object({
    'provider-account': z.boolean(),
    'seller-details': z.boolean(),
    'shop-terms': z.boolean(),
    'privacy-policy': z.boolean(),
  } satisfies Record<ShopCondition, z.ZodBoolean>),
})

export type EditionShop = z.infer<typeof editionShopSchema>

const link = z.httpUrl().max(2000).nullable()

/**
 * What an org sets of the shop: the settings of the catalog. An address is a page on the web, or
 * none; the two ages come together, the second above the first, and a third age above them makes the
 * senior band. A band's message and block are set band by band: an edition's setting of a band
 * that is cleared is deleted. The edition's questions, which
 * the shop's footer links, are written under its page (docs/specs/0019-edition-faq.md).
 */
export const updateEditionShopSchema = z
  .strictObject({
    ageBands: z
      .strictObject({
        teenFromAge: z.number().int().min(1).max(149),
        adultFromAge: z.number().int().min(2).max(150),
        // Left out, there is no senior band.
        seniorFromAge: z.number().int().max(150).nullable().optional(),
      })
      .refine((ages) => ages.adultFromAge > ages.teenFromAge, {
        path: ['adultFromAge'],
        message: 'An adult is older than a teen',
      })
      .refine((ages) => ages.seniorFromAge == null || ages.seniorFromAge > ages.adultFromAge, {
        path: ['seniorFromAge'],
        message: 'A senior is older than an adult',
      })
      .nullable(),
    // The bands it names change; the others stay.
    ageBandSettings: z.strictObject(
      Object.fromEntries(
        AGE_BANDS.map((band) => [band, updateAgeBandSettingSchema.optional()]),
      ) as {
        [Band in AgeBand]: z.ZodOptional<typeof updateAgeBandSettingSchema>
      },
    ),
    guardianConsentFormUrl: link,
    merchPreorderDeadline: timestamp.nullable(),
    merchOnlyEnabled: z.boolean(),
    salesClosedMessage: z.string().trim().min(1).max(1000).nullable(),
    pickupInformation: z.string().trim().min(1).max(1000).nullable(),
    openingHours: z.string().trim().min(1).max(1000).nullable(),
    reminderDaysBefore: z.number().int().min(1).max(60).nullable(),
  })
  .partial()

export type UpdateEditionShop = z.infer<typeof updateEditionShopSchema>

/** What a legal document is; opening the shop asks for the first two. */
export const DOCUMENT_KINDS = ['shop-terms', 'privacy-policy', 'edition-rules', 'other'] as const

export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

/** The kinds a shop cannot open without. */
export const REQUIRED_DOCUMENT_KINDS = [
  'shop-terms',
  'privacy-policy',
] as const satisfies readonly DocumentKind[]

/** A version is taken as a PDF alone, among the types the storage keeps. */
export const DOCUMENT_TYPES = ['application/pdf'] as const satisfies readonly FileType[]

/** The largest version, in bytes. */
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024

/** What one edition may hold: its shop answers them all at once, to anyone who asks. */
export const MAX_EDITION_DOCUMENTS = 30
export const MAX_DOCUMENT_VERSIONS = 50
export const MAX_EDITION_CONSENTS = 20

/** A version of a document: a file published once and never changed, numbered within its document. */
export const documentVersionSchema = z.object({
  id: z.uuid(),
  number: z.number().int().positive(),
  publishedAt: timestamp,
  file: z.object({ name: z.string(), size: z.number().int().positive() }),
})

export type DocumentVersion = z.infer<typeof documentVersionSchema>

/** A legal document of an edition with its versions, the newest first. */
export const documentSchema = z.object({
  id: z.uuid(),
  editionId: z.uuid(),
  kind: z.enum(DOCUMENT_KINDS),
  title: z.string(),
  /** Hidden from the shop; the orders that accepted it keep it. */
  hidden: z.boolean(),
  versions: z.array(documentVersionSchema),
})

export type EditionDocument = z.infer<typeof documentSchema>

const title = z.string().trim().min(1).max(200)

export const createDocumentSchema = z.strictObject({ kind: z.enum(DOCUMENT_KINDS), title })

/** A document keeps its kind: what changes is its title and whether the shop shows it. */
export const updateDocumentSchema = z.strictObject({ title, hidden: z.boolean() }).partial()

export type UpdateDocument = z.infer<typeof updateDocumentSchema>

export const publishVersionSchema = z.strictObject({ file: uploadedFileSchema })

/**
 * A consent of an edition: the sentence a buyer accepts, the document it links when it links one,
 * whether the buyer must accept it, and its place in the list, counted from 1.
 */
export const consentSchema = z.object({
  id: z.uuid(),
  editionId: z.uuid(),
  documentId: z.uuid().nullable(),
  text: z.string(),
  isRequired: z.boolean(),
  position: z.number().int().positive(),
  /** Hidden from the shop; the orders that accepted it keep it. */
  hidden: z.boolean(),
  /** Whether an order accepted it: its sentence then stays as those orders' buyers saw it. */
  accepted: z.boolean(),
})

export type Consent = z.infer<typeof consentSchema>

const sentence = z.string().trim().min(1).max(1000)

/** A new consent takes the last place of the list. */
export const createConsentSchema = z.strictObject({
  text: sentence,
  isRequired: z.boolean(),
  documentId: z.uuid().nullable().optional(),
})

export type CreateConsent = z.infer<typeof createConsentSchema>

/**
 * A place past the end is the last one; the others make room in their order. The document a
 * consent links is set with it and never changed: a consent that should link another is a new one.
 * So is one that should say something else once an order accepted it: its sentence stays.
 */
export const updateConsentSchema = z
  .strictObject({
    text: sentence,
    isRequired: z.boolean(),
    position: z.number().int().positive(),
    hidden: z.boolean(),
  })
  .partial()

export type UpdateConsent = z.infer<typeof updateConsentSchema>

const edition = z.object({ params: z.object({ editionId: z.string() }) })
const document = z.object({ params: z.object({ editionId: z.string(), documentId: z.string() }) })
const consent = z.object({ params: z.object({ editionId: z.string(), consentId: z.string() }) })

/**
 * What issuing a link asks of a shop, beside it not being open (I2): the convention's seller's
 * details complete, and a published version of the edition's shop terms and of its privacy
 * policy. It asks for no provider account.
 */
export const VERIFICATION_CONDITIONS = ['seller-details', 'shop-terms', 'privacy-policy'] as const

export type VerificationCondition = (typeof VERIFICATION_CONDITIONS)[number]

/** Whether the shop has a link that opens, until when, and each condition of issuing one as met. */
export const shopVerificationLinkSchema = z.object({
  opens: z.boolean(),
  /** Until when the link opens; null while the shop has none. */
  expiresAt: timestamp.nullable(),
  conditions: z.object({
    'seller-details': z.boolean(),
    'shop-terms': z.boolean(),
    'privacy-policy': z.boolean(),
  } satisfies Record<VerificationCondition, z.ZodBoolean>),
})

export type ShopVerificationLink = z.infer<typeof shopVerificationLinkSchema>

/**
 * Whether issuing replaces the link the shop has: a first issue is refused while one opens, so that
 * ending a link is always asked for (docs/specs/0030-shop-verification-link.md, I3).
 */
export const issueVerificationLinkSchema = z.strictObject({ replace: z.boolean() })

/** A link just issued, with its whole address: shown once, and never read back (I4). */
export const issuedVerificationLinkSchema = z.object({
  link: z.string(),
  expiresAt: timestamp,
})

export type IssuedVerificationLink = z.infer<typeof issuedVerificationLinkSchema>

export const editionShopRoutes = {
  get: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/shop',
      summary:
        "The edition's shop: whether it is open and each condition of opening as met or missing; needs tickets>=read",
    })
    .input(edition)
    .output(editionShopSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/shop',
      summary:
        "Set the settings of the edition's catalog: the ages of its age bands, the message and the block of each band, the guardian consent form, the pre-order deadline, merch-only orders and the message of a shop with nothing on sale; refused with shop.age-band-allowed, its params naming the ticket types, for blocking a band some allow; needs tickets=write",
    })
    .input(edition.extend({ body: updateEditionShopSchema }))
    .output(editionShopSchema),
  open: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/shop/open',
      summary:
        "Open the edition's shop, ending its test mode with its test orders; refused with shop.not-ready, its params naming every condition that is missing; needs tickets=write",
    })
    .input(edition)
    .output(editionShopSchema),
  close: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/shop/close',
      summary: "Close the edition's shop, which stops new orders alone; needs tickets=write",
    })
    .input(edition)
    .output(editionShopSchema),
  startTesting: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/shop/start-testing',
      summary:
        "Put the edition's shop in test mode, in which its orgs order through the convention's test account; refused with shop.open for an open shop and shop.test-account-not-ready; needs tickets=write",
    })
    .input(edition)
    .output(editionShopSchema),
  endTesting: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/shop/end-testing',
      summary:
        "End the test mode of the edition's shop, which deletes its test orders with what they hold; needs tickets=write",
    })
    .input(edition)
    .output(editionShopSchema),
  verificationLink: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/shop/verification-link',
      summary:
        "Whether the edition's shop has a verification link that opens and until when, and each condition of issuing one as met or missing; the link itself is never read back; needs tickets>=read",
    })
    .input(edition)
    .output(shopVerificationLinkSchema),
  issueVerificationLink: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/shop/verification-link',
      summary:
        "Issue the verification link of the edition's shop, ending the one before: its whole address and until when it opens, this once; refused with shop.open for an open shop, shop.verification-not-ready, its params naming every condition that is missing, and shop.verification-link-exists when the body does not say it replaces and the shop has a link that opens; needs tickets=write",
    })
    .input(z.object({ params: edition.shape.params, body: issueVerificationLinkSchema }))
    .output(issuedVerificationLinkSchema),
  endVerificationLink: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/shop/verification-link',
      successStatus: 204,
      summary: "End the verification link of the edition's shop; needs tickets=write",
    })
    .input(edition),
}

export const documentRoutes = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/documents',
      summary:
        "The edition's legal documents with their versions, hidden ones too; needs tickets>=read",
    })
    .input(edition)
    .output(z.array(documentSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/documents',
      successStatus: 201,
      summary: 'Add a legal document, up to the limit of an edition; needs tickets=write',
    })
    .input(edition.extend({ body: createDocumentSchema }))
    .output(documentSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/documents/{documentId}',
      summary:
        "Change a document's title, hide it or show it; a document the open shop needs is not hidden; needs tickets=write",
    })
    .input(document.extend({ body: updateDocumentSchema }))
    .output(documentSchema),
  publishVersion: tenantRoute
    .meta({ takesFile: { maxSize: MAX_DOCUMENT_SIZE } })
    .route({
      method: 'POST',
      path: '/editions/{editionId}/documents/{documentId}/versions',
      successStatus: 201,
      summary:
        'Publish a PDF as the next version of a document, never changed afterwards; needs tickets=write',
    })
    .input(document.extend({ body: publishVersionSchema }))
    .output(documentSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/documents/{documentId}',
      successStatus: 204,
      summary:
        'Delete a document with its versions, unless a consent links it or the open shop needs it; needs tickets=write',
    })
    .input(document),
}

export const consentRoutes = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/consents',
      summary: "The edition's consents in their order, hidden ones too; needs tickets>=read",
    })
    .input(edition)
    .output(z.array(consentSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/consents',
      successStatus: 201,
      summary:
        'Add a consent at the end of the list, up to the limit of an edition; needs tickets=write',
    })
    .input(edition.extend({ body: createConsentSchema }))
    .output(consentSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/consents/{consentId}',
      summary:
        'Change the sentence of a consent or whether it is required, move it to a place of the list, hide it or show it; the document it links stays; refused with consent.accepted for another sentence once an order accepted the consent; needs tickets=write',
    })
    .input(consent.extend({ body: updateConsentSchema }))
    .output(consentSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/consents/{consentId}',
      successStatus: 204,
      summary: 'Delete a consent; needs tickets=write',
    })
    .input(consent),
}
