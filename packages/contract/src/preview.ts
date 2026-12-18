import { z } from 'zod'
import { offerSchema } from './checkout'
import { tenantRoute, timestamp, textId } from './common'
import {
  publicEditionSchema,
  publicGettingThereSchema,
  publicPartnerSectionSchema,
  publicQuestionSchema,
} from './public'

// What the orgs of an edition see of it before it is public
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md): each part as anyone will read
// it, under the permission that holds the part in the panel. The public routes do not change.

/**
 * An edition the account sees, as anyone will read it once it is published, with whether it is,
 * and the parts of it the account reads: `page` its partners, its questions and the way to its
 * venue, `shop` its shop's offer and its checkout.
 */
export const previewEditionSchema = publicEditionSchema.extend({
  isPublished: z.boolean(),
  reads: z.object({ page: z.boolean(), shop: z.boolean() }),
})

export type PreviewEdition = z.infer<typeof previewEditionSchema>

const edition = z.object({ params: z.object({ editionId: textId() }) })

/**
 * The shop's offer as its orgs see it before it opens, made at a moment they choose
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export const previewOfferSchema = offerSchema.extend({
  /** The moment the offer is made at: the ticket types and the merchandise as they stand then. */
  at: timestamp,
  /**
   * The moments from now on at which the offer changes, in their order, the first of them now;
   * none in a shop in test mode, which its orgs order from now.
   */
  moments: z.array(timestamp),
})

export type PreviewOffer = z.infer<typeof previewOfferSchema>

export const previewContract = {
  editions: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/preview/editions',
      summary:
        'The editions the account sees, published or not, newest first, each with whether it is published and the parts of it the account reads; needs a membership',
    })
    .output(z.array(previewEditionSchema)),
  partners: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/editions/{editionId}/preview/partners',
      summary:
        "The sections of partners the edition's page shows, published or not, each with the partners it shows; needs editionPage>=read",
    })
    .input(edition)
    .output(z.array(publicPartnerSectionSchema)),
  questions: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/editions/{editionId}/preview/questions',
      summary:
        "The questions the edition's page shows, published or not, in their order; needs editionPage>=read",
    })
    .input(edition)
    .output(z.array(publicQuestionSchema)),
  gettingThere: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/editions/{editionId}/preview/getting-there',
      summary:
        "The travel options and the spots of the edition's venue, published or not, in their order; needs editionPage>=read",
    })
    .input(edition)
    .output(publicGettingThereSchema),
  shop: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/editions/{editionId}/preview/shop',
      summary:
        "The offer of the edition's shop as it is or would be open, the edition published or not, at the moment `at` asks for, now for one past, or by default the first one from now at which a ticket type is on sale, with the moments the offer changes at: `open` says whether it is, and the seller and the provider are named only while it is; no discount code is entered; needs tickets>=read",
    })
    .input(edition.extend({ query: z.strictObject({ at: timestamp.optional() }) }))
    .output(previewOfferSchema),
}
