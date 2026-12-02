import { z } from 'zod'
import { level, tenantRoute, timestamp } from './common'
import { memberAccountSchema } from './tenants'

/**
 * Part of the convention page addresses (PRODUCT.md 6): lowercase letters, digits, hyphens. The
 * database holds the same pattern as the check editions_slug_format.
 */
export const editionSlug = z.string().regex(/^[a-z0-9-]{1,40}$/)

export const editionSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  startsAt: timestamp,
  endsAt: timestamp,
  isActive: z.boolean(),
  isPublished: z.boolean(),
  venueName: z.string().nullable(),
  venueAddress: z.string().nullable(),
  venueCity: z.string().nullable(),
  venueLatitude: z.number().nullable(),
  venueLongitude: z.number().nullable(),
})

export type Edition = z.infer<typeof editionSchema>

const editionFields = z.object({
  slug: editionSlug,
  name: z.string().trim().min(1).max(200),
  startsAt: timestamp,
  endsAt: timestamp,
})

/** A part of the venue: text when given, null to clear it, never an empty text. */
const venuePart = (max: number) => z.string().trim().min(1).max(max).nullable().optional()

/**
 * A coordinate of the venue's point on a map, in degrees: a number no further from zero than
 * `limit` when given, null to clear it. The database holds the same ranges as the check
 * editions_venue_point_in_range.
 */
const coordinate = (limit: number) => z.number().min(-limit).max(limit).nullable().optional()

/**
 * Where an edition takes place: the name of the place, its address and its city, each optional,
 * and its point on a map, a latitude and a longitude that go together.
 */
const venueFields = {
  venueName: venuePart(200),
  venueAddress: venuePart(300),
  venueCity: venuePart(100),
  venueLatitude: coordinate(90),
  venueLongitude: coordinate(180),
}

/**
 * The point is whole: a request gives both coordinates, clears both with null or leaves both out.
 * The issue names the coordinate the request gives less of than the other. The database holds the
 * same rule as the check editions_venue_point_whole.
 */
const wholeVenuePoint = (
  venue: { venueLatitude?: number | null; venueLongitude?: number | null },
  ctx: z.core.$RefinementCtx,
) => {
  const given = (coordinate: number | null | undefined) =>
    coordinate === undefined ? 0 : coordinate === null ? 1 : 2
  const latitude = given(venue.venueLatitude)
  const longitude = given(venue.venueLongitude)
  if (latitude === longitude) return
  ctx.addIssue({
    code: 'custom',
    path: [latitude < longitude ? 'venueLatitude' : 'venueLongitude'],
    message: 'venueLatitude and venueLongitude are set together and cleared together',
  })
}

export const endsAfterStart = (e: { startsAt?: string; endsAt?: string }) =>
  !e.startsAt || !e.endsAt || new Date(e.endsAt) > new Date(e.startsAt)
export const endsAfterStartIssue = { message: 'endsAt must be after startsAt', path: ['endsAt'] }

export const createEditionSchema = editionFields
  .extend(venueFields)
  .strict()
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(wholeVenuePoint)

export const updateEditionSchema = editionFields
  .extend({ isPublished: z.boolean() })
  .partial()
  .extend(venueFields)
  .strict()
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(wholeVenuePoint)

export const editionMemberSchema = z.object({
  tenantMembershipId: z.uuid(),
  account: memberAccountSchema,
  programAccess: level,
  websiteContentAccess: level,
  editionPageAccess: level,
  ticketsAccess: level,
})

export type EditionMember = z.infer<typeof editionMemberSchema>

export const editionAccessSchema = z
  .object({
    programAccess: level,
    websiteContentAccess: level,
    editionPageAccess: level,
    ticketsAccess: level,
  })
  .strict()

const edition = z.object({ params: z.object({ editionId: z.string() }) })
const editionMember = z.object({
  params: z.object({ editionId: z.string(), tenantMembershipId: z.string() }),
})

export const editionsContract = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions',
      summary: 'Every edition of the tenant, newest first; needs a membership',
    })
    .output(z.array(editionSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions',
      successStatus: 201,
      summary: 'Create an edition, inactive and unpublished; needs settings=write',
    })
    .input(z.object({ body: createEditionSchema }))
    .output(editionSchema),
  get: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}',
      summary: 'One edition; needs a membership',
    })
    .input(edition)
    .output(editionSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}',
      summary: 'Change an edition, publication included; needs settings=write',
    })
    .input(edition.extend({ body: updateEditionSchema }))
    .output(editionSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}',
      successStatus: 204,
      summary: 'Delete an inactive edition; needs settings=write',
    })
    .input(edition),
  activate: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/activate',
      summary: 'Make the edition the active one, deactivating the previous; needs settings=write',
    })
    .input(edition)
    .output(editionSchema),
  members: {
    list: tenantRoute
      .route({
        method: 'GET',
        path: '/editions/{editionId}/members',
        summary: 'Edition-level permissions of the team; needs settings>=read',
      })
      .input(edition)
      .output(z.array(editionMemberSchema)),
    put: tenantRoute
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/members/{tenantMembershipId}',
        summary:
          "Set an org's edition-level permissions; needs settings=write, passes anti-escalation",
      })
      .input(editionMember.extend({ body: editionAccessSchema }))
      .output(editionMemberSchema),
    remove: tenantRoute
      .route({
        method: 'DELETE',
        path: '/editions/{editionId}/members/{tenantMembershipId}',
        successStatus: 204,
        summary: "Remove an org's access to the edition; needs settings=write",
      })
      .input(editionMember),
  },
}
