import { z } from 'zod'
import { tenantRoute, timestamp, uuid, textId } from './common'
import { endsAfterStart, endsAfterStartIssue } from './editions'
import { memberAccountSchema } from './tenants'

export const MAX_SPEAKERS = 10

/** What one edition may hold: its public programme is one answer, sent to anyone who asks. */
export const MAX_PROGRAM_ITEMS = 1000

export const programItemSchema = z.object({
  id: uuid(),
  editionId: uuid(),
  title: z.string(),
  description: z.string().nullable(),
  startsAt: timestamp,
  endsAt: timestamp,
  speakers: z.array(memberAccountSchema),
})

export type ProgramItem = z.infer<typeof programItemSchema>

const programItemFields = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().max(5000).nullable(),
  startsAt: timestamp,
  endsAt: timestamp,
})

export const createProgramItemSchema = programItemFields
  .partial({ description: true })
  .strict()
  .refine(endsAfterStart, endsAfterStartIssue)

export const updateProgramItemSchema = programItemFields
  .partial()
  .strict()
  .refine(endsAfterStart, endsAfterStartIssue)

export type UpdateProgramItem = z.infer<typeof updateProgramItemSchema>

/** The whole list of an item's speakers, by the email of their accounts. */
export const putSpeakersSchema = z
  .object({ emails: z.array(z.email().max(254)).max(MAX_SPEAKERS) })
  .strict()

const edition = z.object({ params: z.object({ editionId: textId() }) })
const programItem = z.object({
  params: z.object({ editionId: textId(), programItemId: textId() }),
})

export const programContract = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/program-items',
      summary: "The edition's programme items by start time; needs program>=read",
    })
    .input(edition)
    .output(z.array(programItemSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/program-items',
      successStatus: 201,
      summary: 'Create a programme item, up to the limit of an edition; needs program=write',
    })
    .input(edition.extend({ body: createProgramItemSchema }))
    .output(programItemSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/program-items/{programItemId}',
      summary: 'Change a programme item; needs program=write',
    })
    .input(programItem.extend({ body: updateProgramItemSchema }))
    .output(programItemSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/program-items/{programItemId}',
      successStatus: 204,
      summary: 'Delete a programme item with its speakers; needs program=write',
    })
    .input(programItem),
  speakers: {
    put: tenantRoute
      .route({
        method: 'PUT',
        path: '/editions/{editionId}/program-items/{programItemId}/speakers',
        summary:
          "Replace an item's speakers; needs program=write; an address without a confirmed account answers 404",
      })
      .input(programItem.extend({ body: putSpeakersSchema }))
      .output(programItemSchema),
  },
}
