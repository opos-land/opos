import { z } from 'zod'
import { tenantRoute, uuid, textId } from './common'
import { plainLine, plainText } from './text'

// An edition's questions (docs/specs/0019-edition-faq.md): one list the organizers write and
// order, each question with its answer in plain text, behind the permission of the edition's page.

/** What one edition may hold (Q5). */
export const MAX_QUESTIONS = 50

/** How long a question's wording and its answer may be (Q1). */
export const MAX_QUESTION_LENGTH = 200
export const MAX_ANSWER_LENGTH = 2000

/** A question as the panel shows it, a hidden one too. */
export const questionSchema = z.object({
  id: uuid(),
  question: z.string(),
  answer: z.string(),
  /** Its place among the edition's questions, which a change of place names. */
  position: z.number().int().positive(),
  hidden: z.boolean(),
})

export type Question = z.infer<typeof questionSchema>

const wording = plainLine(MAX_QUESTION_LENGTH)
/** Plain text: its line breaks kept, an empty line between paragraphs (A1). */
const answer = plainText(MAX_ANSWER_LENGTH)

export const createQuestionSchema = z.strictObject({ question: wording, answer })

export type CreateQuestion = z.infer<typeof createQuestionSchema>

export const updateQuestionSchema = z
  .strictObject({
    question: wording,
    answer,
    position: z.number().int().positive(),
    hidden: z.boolean(),
  })
  .partial()

export type UpdateQuestion = z.infer<typeof updateQuestionSchema>

const edition = z.object({ params: z.object({ editionId: textId() }) })
const question = z.object({ params: z.object({ editionId: textId(), questionId: textId() }) })

export const questionsContract = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/questions',
      summary: "The edition's questions in their order, hidden ones too; needs editionPage>=read",
    })
    .input(edition)
    .output(z.array(questionSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/questions',
      successStatus: 201,
      summary: 'Add a question last, up to the limit of an edition; needs editionPage=write',
    })
    .input(edition.extend({ body: createQuestionSchema }))
    .output(questionSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/questions/{questionId}',
      summary:
        'Change a question or its answer, move it to a place, hide it or show it; needs editionPage=write',
    })
    .input(question.extend({ body: updateQuestionSchema }))
    .output(questionSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/questions/{questionId}',
      successStatus: 204,
      summary: 'Delete a question; needs editionPage=write',
    })
    .input(question),
}
