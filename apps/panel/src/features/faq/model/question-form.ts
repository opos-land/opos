import { type CreateQuestion, MAX_ANSWER_LENGTH, MAX_QUESTION_LENGTH } from '@opos/contract'

// What the form of a question holds and sends (docs/specs/0019-edition-faq.md, Q1, A1). The API
// checks every field again.

/** The fields of a question as the form holds them: text, as a person types it. */
export interface QuestionFields {
  question: string
  answer: string
}

export type QuestionProblem = 'question' | 'answer'

/** Line breaks however a browser wrote them, as the API keeps them. */
const lines = (text: string) => text.replace(/\r\n?/g, '\n')

/** The body the fields make, or what is wrong with them. */
export function questionBody(
  fields: QuestionFields,
): { body: CreateQuestion } | { problems: QuestionProblem[] } {
  const question = fields.question.trim()
  const answer = lines(fields.answer).trim()
  const problems: QuestionProblem[] = []
  if (!question || question.length > MAX_QUESTION_LENGTH || /[\r\n]/.test(question)) {
    problems.push('question')
  }
  if (!answer || answer.length > MAX_ANSWER_LENGTH) problems.push('answer')
  return problems.length > 0 ? { problems } : { body: { question, answer } }
}
