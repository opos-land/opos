import { z } from 'zod'
import { offerSchema } from './checkout'
import { publicRoute, timestamp, textId } from './common'
import {
  publicEditionSchema,
  publicGettingThereSchema,
  publicPartnerSectionSchema,
  publicQuestionSchema,
  publicTenantSchema,
} from './public'

// The verification link of an edition's shop (docs/specs/0030-shop-verification-link.md): whoever
// holds it sees the edition's page and its shop before the shop opens. The issuing routes and
// their shapes sit with the edition's shop (edition-shop.ts); the routes here are the holder's,
// public, with the token in the body of each request.

/** The token of a verification link, as its address carries it after the `#`. */
export const verificationTokenSchema = z.string().min(20).max(200)

const token = z.object({ body: z.strictObject({ token: verificationTokenSchema }) })
const file = z.object({
  params: z.object({ fileId: textId(), variant: z.string() }),
  body: z.strictObject({ token: verificationTokenSchema }),
})

/**
 * What a link opens (V1-V5): the convention as its public page shows it, with its slug, by which
 * the portal reads its documents and logo, the edition as the
 * public edition, the parts of the edition's page, the shop's offer and until when the link opens.
 */
export const openedShopVerificationSchema = z.object({
  convention: publicTenantSchema.extend({ slug: z.string() }),
  edition: publicEditionSchema,
  parts: z.object({
    partners: z.array(publicPartnerSectionSchema),
    questions: z.array(publicQuestionSchema),
    gettingThere: publicGettingThereSchema,
  }),
  offer: offerSchema,
  expiresAt: timestamp,
})

export type OpenedShopVerification = z.infer<typeof openedShopVerificationSchema>

const picture = z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })

export const shopVerificationContract = {
  open: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/shop-verification/open',
      summary:
        "What a verification link opens, by the token in the body: the convention, the edition, the parts of its page and the shop's offer as the preview shows it at its default moment, with the seller and the provider of the convention's live account; a link that does not open, for whatever reason, is not found; no sign-in",
    })
    .input(token)
    .output(openedShopVerificationSchema),
  merchandiseFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'POST',
      path: '/public/shop-verification/merchandise-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        "A picture or a size chart of a merchandise item of the link's edition, in one of its sizes, kept by no cache; the token in the body; a link that does not open is not found; no sign-in",
    })
    .input(file)
    .output(picture),
  addOnFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'POST',
      path: '/public/shop-verification/add-on-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        "The picture of an add-on of the link's edition, in one of its sizes, kept by no cache; the token in the body; a link that does not open is not found; no sign-in",
    })
    .input(file)
    .output(picture),
  partnerFile: publicRoute
    .meta({ servesFile: true, portal: true })
    .route({
      method: 'POST',
      path: '/public/shop-verification/partner-files/{fileId}/{variant}',
      outputStructure: 'detailed',
      summary:
        "The logo of a partner of the link's edition, in one of its sizes, kept by no cache; the token in the body; a link that does not open is not found; no sign-in",
    })
    .input(file)
    .output(picture),
}
