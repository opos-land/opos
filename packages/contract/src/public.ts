import { z } from 'zod'
import { logoSchema } from './branding'
import {
  attemptHeaders,
  botCheckChallengeSchema,
  offerSchema,
  orderResultSchema,
  placedOrderSchema,
  placeVisitorOrderSchema,
  quoteRequestSchema,
  quoteSchema,
  resultTokenHeaders,
  startedAttemptSchema,
} from './checkout'
import { publicRoute, timestamp, uuid, textId } from './common'
import { ownLinkPreviewSchema } from './link-previews'
import { partnerLogoSchema, PARTNER_SIZES } from './partners'
import { publicProfileSchema, reportProfileSchema } from './profiles'
import { questionSchema } from './questions'
import { spotSchema, travelOptionSchema } from './edition-map'

// What a convention's page shows to anyone. A field added here is public at once.

export const publicTenantSchema = z.object({
  name: z.string(),
  defaultLocale: z.string(),
  timezone: z.string(),
  logo: logoSchema.nullable(),
  /** What a shared link to the convention's page shows of its own. */
  linkPreview: ownLinkPreviewSchema,
})

export type PublicTenant = z.infer<typeof publicTenantSchema>

export const publicEditionSchema = z.object({
  id: uuid(),
  slug: z.string(),
  name: z.string(),
  startsAt: timestamp,
  endsAt: timestamp,
  isActive: z.boolean(),
  venueName: z.string().nullable(),
  venueAddress: z.string().nullable(),
  venueCity: z.string().nullable(),
  venueLatitude: z.number().nullable(),
  venueLongitude: z.number().nullable(),
  venueNote: z.string().nullable(),
})

export type PublicEdition = z.infer<typeof publicEditionSchema>

/** A published edition with what a shared link to its page and to its shop shows of its own. */
export const publicEditionPageSchema = publicEditionSchema.extend({
  linkPreview: ownLinkPreviewSchema,
  shopLinkPreview: ownLinkPreviewSchema,
})

export type PublicEditionPage = z.infer<typeof publicEditionPageSchema>

/**
 * A section of a published edition's partners, with the partners it shows, the largest first and
 * in their places within a size (docs/specs/0018-edition-partners.md, D1-D4).
 */
export const publicPartnerSectionSchema = z.object({
  name: z.string(),
  partners: z.array(
    z.object({
      id: uuid(),
      name: z.string(),
      size: z.enum(PARTNER_SIZES),
      url: z.string().nullable(),
      description: z.string().nullable(),
      logo: partnerLogoSchema.nullable(),
    }),
  ),
})

export type PublicPartnerSection = z.infer<typeof publicPartnerSectionSchema>

/**
 * A question a published edition shows, by its wording and its answer
 * (docs/specs/0019-edition-faq.md, D1).
 */
export const publicQuestionSchema = questionSchema.pick({ id: true, question: true, answer: true })

export type PublicQuestion = z.infer<typeof publicQuestionSchema>

/**
 * The way to a published edition's venue (docs/specs/0021-edition-map.md, D1-D2): its travel
 * options and its spots in their order, without their places.
 */
export const publicGettingThereSchema = z.object({
  travelOptions: z.array(travelOptionSchema.omit({ position: true })),
  spots: z.array(spotSchema.omit({ position: true })),
})

export type PublicGettingThere = z.infer<typeof publicGettingThereSchema>

/**
 * A row of the list of editions on the portal's home page: a published edition and its convention,
 * read across conventions (docs/adr/0043-list-every-published-edition-on-the-portals-home-page.md).
 * A field added here is public at once, for every convention.
 */
/**
 * Where the ticket sales of a coming edition stand, as the list says: on sale, from the lowest
 * price a ticket costs now to the highest; not started, while its shop is closed or a ticket type
 * is still to come; sold out; or over. It counts what the shop would sell: a hidden ticket type
 * never, and a sold-out one only to say that it is.
 */
export const listedTicketSalesSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('on-sale'),
    fromMinor: z.number().int().nonnegative(),
    toMinor: z.number().int().nonnegative(),
  }),
  z.object({ state: z.literal('not-yet') }),
  z.object({ state: z.literal('sold-out') }),
  z.object({ state: z.literal('closed') }),
])

export type ListedTicketSales = z.infer<typeof listedTicketSalesSchema>

export const listedEditionSchema = z.object({
  id: uuid(),
  slug: z.string(),
  name: z.string(),
  startsAt: timestamp,
  endsAt: timestamp,
  venueCity: z.string().nullable(),
  venueLatitude: z.number().nullable(),
  venueLongitude: z.number().nullable(),
  tenant: z.object({
    slug: z.string(),
    name: z.string(),
    timezone: z.string(),
    logo: logoSchema.nullable(),
  }),
  /** Of a coming edition; null in the part of past ones. */
  ticketSales: listedTicketSalesSchema.nullable(),
})

export type ListedEdition = z.infer<typeof listedEditionSchema>

/** The parts of the list: the editions that have not ended, and those that have. */
export const EDITION_LIST_PERIODS = ['coming', 'past'] as const

export type EditionListPeriod = (typeof EDITION_LIST_PERIODS)[number]

/** The rows of a page of the list, when the request names no size, and the most it may ask for. */
export const EDITION_LIST_PAGE = 20
export const MAX_EDITION_LIST_PAGE = 50

const PLACE = /^(-?\d{1,15})_(.+)$/

/**
 * The place in a part of the list a page continues from: the moment its last row is ordered by, to
 * the millisecond, and that row's identifier. The page names it and the next request gives it
 * back; the API compares with it and looks nothing up by it, so a place made up of an edition that
 * is not listed answers nothing of that edition.
 */
export const editionListPlace = {
  write: (moment: Date, id: string) => `${moment.getTime()}_${id}`,
  read(place: string): { moment: Date; id: string } | null {
    const match = PLACE.exec(place)
    if (!match || !uuid().safeParse(match[2]).success) return null
    return { moment: new Date(Number(match[1])), id: match[2]! }
  },
}

export const editionListQuerySchema = z.strictObject({
  period: z.enum(EDITION_LIST_PERIODS),
  /** The `next` of the page before. */
  after: z
    .string()
    .refine((place) => editionListPlace.read(place) !== null, 'Not a place in the list')
    .optional(),
  limit: z.coerce.number().int().min(1).max(MAX_EDITION_LIST_PAGE).default(EDITION_LIST_PAGE),
})

/** A page of a part of the list, and the place the next one continues from; null after the last. */
export const editionListSchema = z.object({
  editions: z.array(listedEditionSchema),
  next: z.string().nullable(),
})

export type EditionList = z.infer<typeof editionListSchema>

/**
 * A speaker as the programme shows it to anyone: its public name, and the identifier of its
 * profile while that is published (docs/specs/0017-public-name.md, U2; 0016-public-profile.md,
 * P11). Never the account's own identifier, its email address or its first and last name.
 */
export const publicSpeakerSchema = z.object({
  publicName: z.string().nullable(),
  profileId: uuid().nullable(),
})

export type PublicSpeaker = z.infer<typeof publicSpeakerSchema>

export const publicProgramItemSchema = z.object({
  id: uuid(),
  title: z.string(),
  description: z.string().nullable(),
  startsAt: timestamp,
  endsAt: timestamp,
  speakers: z.array(publicSpeakerSchema),
  likeCount: z.number().int().nonnegative(),
})

export type PublicProgramItem = z.infer<typeof publicProgramItemSchema>

const tenant = z.object({ params: z.object({ slug: z.string() }) })
const edition = z.object({ params: z.object({ slug: z.string(), editionSlug: z.string() }) })
const programItem = z.object({
  params: z.object({ slug: z.string(), editionSlug: z.string(), programItemId: textId() }),
})
const logoFile = z.object({
  params: z.object({ slug: z.string(), fileId: textId(), variant: z.string() }),
})
const documentVersion = z.object({
  params: z.object({ slug: z.string(), versionId: textId() }),
})
const merchandiseFile = z.object({
  params: z.object({ slug: z.string(), fileId: textId(), variant: z.string() }),
})

const profile = z.object({ params: z.object({ profileId: textId() }) })
const avatarFile = z.object({ params: z.object({ fileId: textId(), variant: z.string() }) })

/** An order a public address names, opened by its result token alone. */
const order = z.object({
  params: z.object({ slug: z.string(), orderId: textId() }),
  headers: resultTokenHeaders,
})

export const publicContract = {
  tenant: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}',
      summary: "A convention's name, language, time zone and logo; no sign-in",
    })
    .input(tenant)
    .output(publicTenantSchema),
  editionList: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/editions',
      summary:
        'The published editions of every convention, the coming ones from the soonest or the past ones from the last ended, a page at a time, a coming one with where its ticket sales stand; no sign-in',
    })
    .input(z.object({ query: editionListQuerySchema }))
    .output(editionListSchema),
  logoFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/logo-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary: "A variant of a convention's logo, as an image; no sign-in",
    })
    .input(logoFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  linkPreviewFile: publicRoute
    .meta({ servesFile: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/link-preview-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        "The picture of the preview of a link to the convention's page, or to the page or the shop of a published edition, as a JPEG; no sign-in",
    })
    .input(logoFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  documentVersion: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/document-versions/{versionId}',
      outputStructure: 'detailed',
      summary:
        "A published version of a legal document of one of the convention's editions, as a download; no sign-in",
    })
    .input(documentVersion)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  merchandiseFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/merchandise-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        'A picture or a size chart of a merchandise item that is not hidden, of a published edition, in one of its sizes; no sign-in',
    })
    .input(merchandiseFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  addOnFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/add-on-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        'The picture of an add-on that is not hidden, of a published edition, in one of its sizes; no sign-in',
    })
    .input(merchandiseFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  partners: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/partners',
      summary:
        "A published edition's sections of partners that show one, each with the partners it shows; no sign-in",
    })
    .input(edition)
    .output(z.array(publicPartnerSectionSchema)),
  partnerFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/partner-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        'The logo of a partner that is not hidden, of a published edition, in one of its sizes; no sign-in',
    })
    .input(merchandiseFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  questions: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/questions',
      summary: 'The questions a published edition shows, in their order; no sign-in',
    })
    .input(edition)
    .output(z.array(publicQuestionSchema)),
  gettingThere: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/getting-there',
      summary:
        "The travel options and the spots of a published edition's venue, in their order; no sign-in",
    })
    .input(edition)
    .output(publicGettingThereSchema),
  shop: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/shop',
      summary:
        "The offer of a published edition's shop: what is on sale and at which price, what the checkout asks and links, the seller's details and what the payment provider's module requires; no sign-in",
    })
    .input(edition)
    .output(offerSchema),
  shopQuote: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/tenants/{slug}/editions/{editionSlug}/shop/quote',
      summary:
        'The lines and the total of a cart, with the line of a discount code where one is given; refused with shop.closed, with order.unavailable naming what cannot be had, with order.total-too-high, or with discount-code.refused; no sign-in',
    })
    .input(edition.extend({ body: quoteRequestSchema }))
    .output(quoteSchema),
  botCheckChallenge: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/bot-check/challenges',
      summary:
        'A new challenge of the bot check, which placing an order takes solved; valid for minutes and for one order; no sign-in',
    })
    .output(botCheckChallengeSchema),
  placeOrder: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/tenants/{slug}/editions/{editionSlug}/shop/orders',
      successStatus: 201,
      summary:
        "Place a visitor's order; refused with shop.closed, order.unavailable naming what ran out, order.total-too-high, order.total-too-low below the lowest total its provider takes, order.total-changed with the new total, order.consent-missing, order.consent-changed naming the consent whose document changed since it was shown, order.email-refused, order.too-many-unpaid, order.account-required for an order with nothing to pay or a free ticket, which only an account places, or bot-check.failed; no sign-in",
    })
    .input(edition.extend({ body: placeVisitorOrderSchema }))
    .output(placedOrderSchema),
  orderResult: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/orders/{orderId}/result',
      summary:
        "What the result page shows of an order: its status and number alone; by the order's result token, in a header; no sign-in",
    })
    .input(order)
    .output(orderResultSchema),
  startPaymentAttempt: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/tenants/{slug}/orders/{orderId}/payment-attempts',
      successStatus: 201,
      summary:
        "Start a payment attempt for an order and answer where to send the buyer; by the order's result token, in a header; refused with order.hold-ended, order.already-paid or provider.unavailable; no sign-in",
    })
    .input(order.extend({ headers: attemptHeaders }))
    .output(startedAttemptSchema),
  editions: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions',
      summary: 'The published editions, newest first; no sign-in',
    })
    .input(tenant)
    .output(z.array(publicEditionSchema)),
  activeEdition: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/active-edition',
      summary: 'The active edition while it is published; no sign-in',
    })
    .input(tenant)
    .output(publicEditionSchema),
  edition: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}',
      summary:
        'A published edition, with the previews of the links to its page and its shop; no sign-in',
    })
    .input(edition)
    .output(publicEditionPageSchema),
  programItems: publicRoute
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/program-items',
      summary: "A published edition's programme by start time; no sign-in",
    })
    .input(edition)
    .output(z.array(publicProgramItemSchema)),
  programItem: publicRoute
    .route({
      method: 'GET',
      path: '/public/tenants/{slug}/editions/{editionSlug}/program-items/{programItemId}',
      summary: 'One programme item of a published edition; no sign-in',
    })
    .input(programItem)
    .output(publicProgramItemSchema),
  profile: publicRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/public/profiles/{profileId}',
      summary:
        'A published profile: the public name of its account, its avatar and what it holds; a profile that is not published is not found; no sign-in',
    })
    .input(profile)
    .output(publicProfileSchema),
  avatarFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'GET',
      path: '/public/avatar-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        "A variant of an account's avatar, as an image, whether or not its profile is published; no sign-in",
    })
    .input(avatarFile)
    .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  reportProfile: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/profiles/{profileId}/reports',
      successStatus: 204,
      summary:
        'Report a published profile, with a reason and, when the sender chooses, a note and an email address to answer; a profile that is not published is not found; no sign-in',
    })
    .input(
      profile.extend({
        body: reportProfileSchema,
        headers: z.object({ 'accept-language': z.string().max(200).optional() }),
      }),
    ),
}
