import { z } from 'zod'
import { LOGO_TYPES, MAX_LOGO_SIZE } from './branding'
import { tenantRoute } from './common'
import { uploadedFileSchema } from './files'
import { plainLine } from './text'

// An edition's partners (docs/specs/0018-edition-partners.md): sections the organizers name and
// order, the partners in them with a size, a link and a description, and one logo a partner,
// behind the permission of the edition's page.

/** How prominently the edition's page shows a partner, the largest first. */
export const PARTNER_SIZES = ['large', 'medium', 'small'] as const

export type PartnerSize = (typeof PARTNER_SIZES)[number]

/** What one edition may hold (S4, P6). */
export const MAX_PARTNER_SECTIONS = 20
export const MAX_PARTNERS = 200

/** A logo is taken as the convention's is: JPEG, PNG or WebP of up to 2 MB (L1). */
export const PARTNER_LOGO_TYPES = LOGO_TYPES
export const MAX_PARTNER_LOGO_SIZE = MAX_LOGO_SIZE

/** The sizes a logo is served in, one for each size of a partner. */
export const PARTNER_LOGO_VARIANTS = PARTNER_SIZES

/**
 * A partner's logo as a page shows it: the file its address names, and the width and height of
 * the picture, whose proportions every size keeps.
 */
export const partnerLogoSchema = z.object({
  fileId: z.uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

export type PartnerLogo = z.infer<typeof partnerLogoSchema>

/** A partner as the panel shows it, a hidden one too. */
export const partnerSchema = z.object({
  id: z.uuid(),
  sectionId: z.uuid(),
  name: z.string(),
  size: z.enum(PARTNER_SIZES),
  url: z.string().nullable(),
  description: z.string().nullable(),
  /** Its place among its section's partners, which a change of place names. */
  position: z.number().int().positive(),
  hidden: z.boolean(),
  logo: partnerLogoSchema.nullable(),
})

export type Partner = z.infer<typeof partnerSchema>

/**
 * A section with its partners, the largest first and in their places within a size, as the
 * edition's page orders them (N2).
 */
export const partnerSectionSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  partners: z.array(partnerSchema),
})

export type PartnerSection = z.infer<typeof partnerSectionSchema>

/** A place in a list, counted from 1; one past the end is the last. */
const position = z.number().int().positive()

const sectionName = plainLine(80)
const partnerName = plainLine(120)
/** A link to the partner's own site, which nothing fetches (D5). */
const link = z.httpUrl().max(2000)
const description = plainLine(300)

export const createPartnerSectionSchema = z.strictObject({ name: sectionName })

export type CreatePartnerSection = z.infer<typeof createPartnerSectionSchema>

export const updatePartnerSectionSchema = z.strictObject({ name: sectionName, position }).partial()

export type UpdatePartnerSection = z.infer<typeof updatePartnerSectionSchema>

export const createPartnerSchema = z.strictObject({
  sectionId: z.string(),
  name: partnerName,
  size: z.enum(PARTNER_SIZES).optional(),
  url: link.nullable().optional(),
  description: description.nullable().optional(),
})

export type CreatePartner = z.infer<typeof createPartnerSchema>

/** A change of a partner; another section takes it last, unless the change names its place. */
export const updatePartnerSchema = z
  .strictObject({
    sectionId: z.string(),
    name: partnerName,
    size: z.enum(PARTNER_SIZES),
    url: link.nullable(),
    description: description.nullable(),
    position,
    hidden: z.boolean(),
  })
  .partial()

export type UpdatePartner = z.infer<typeof updatePartnerSchema>

export const putPartnerLogoSchema = z.strictObject({ file: uploadedFileSchema })

const edition = z.object({ params: z.object({ editionId: z.string() }) })
const section = z.object({ params: z.object({ editionId: z.string(), sectionId: z.string() }) })
const partner = z.object({ params: z.object({ editionId: z.string(), partnerId: z.string() }) })

export const partnersContract = {
  sections: {
    list: tenantRoute
      .route({
        method: 'GET',
        path: '/editions/{editionId}/partner-sections',
        summary:
          "The edition's sections in their order with their partners, hidden ones too; needs editionPage>=read",
      })
      .input(edition)
      .output(z.array(partnerSectionSchema)),
    create: tenantRoute
      .route({
        method: 'POST',
        path: '/editions/{editionId}/partner-sections',
        successStatus: 201,
        summary: 'Add a section last, up to the limit of an edition; needs editionPage=write',
      })
      .input(edition.extend({ body: createPartnerSectionSchema }))
      .output(partnerSectionSchema),
    update: tenantRoute
      .route({
        method: 'PATCH',
        path: '/editions/{editionId}/partner-sections/{sectionId}',
        summary: 'Rename a section or move it to a place; needs editionPage=write',
      })
      .input(section.extend({ body: updatePartnerSectionSchema }))
      .output(partnerSectionSchema),
    remove: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/partner-sections/{sectionId}',
        successStatus: 204,
        summary: 'Delete a section, its partners and their logos with it; needs editionPage=write',
      })
      .input(section),
  },
  partners: {
    create: tenantRoute
      .route({
        method: 'POST',
        path: '/editions/{editionId}/partners',
        successStatus: 201,
        summary:
          'Add a partner last in its section, up to the limit of an edition; needs editionPage=write',
      })
      .input(edition.extend({ body: createPartnerSchema }))
      .output(partnerSchema),
    update: tenantRoute
      .route({
        method: 'PATCH',
        path: '/editions/{editionId}/partners/{partnerId}',
        summary:
          'Change a partner, move it to a place or another section, hide it or show it; needs editionPage=write',
      })
      .input(partner.extend({ body: updatePartnerSchema }))
      .output(partnerSchema),
    remove: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/partners/{partnerId}',
        successStatus: 204,
        summary: 'Delete a partner, its logo and the file of it with it; needs editionPage=write',
      })
      .input(partner),
    putLogo: tenantRoute
      .meta({ takesFile: { maxSize: MAX_PARTNER_LOGO_SIZE } })
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/partners/{partnerId}/logo',
        summary: 'Set the logo of a partner, in place of the one it had; needs editionPage=write',
      })
      .input(partner.extend({ body: putPartnerLogoSchema }))
      .output(partnerSchema),
    removeLogo: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/partners/{partnerId}/logo',
        successStatus: 204,
        summary: 'Remove the logo of a partner, its file with it; needs editionPage=write',
      })
      .input(partner),
    file: tenantRoute
      .meta({ servesFile: true, portal: true })
      .route({
        method: 'GET',
        path: '/editions/{editionId}/partner-files/{fileId}/{variant}',
        outputStructure: 'detailed',
        summary:
          "The logo of one of the edition's partners in one of its sizes, of a hidden partner too; needs editionPage>=read",
      })
      .input(
        z.object({
          params: z.object({ editionId: z.string(), fileId: z.string(), variant: z.string() }),
        }),
      )
      .output(z.object({ headers: z.record(z.string(), z.string()), body: z.instanceof(Blob) })),
  },
}
