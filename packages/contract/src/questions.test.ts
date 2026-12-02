import { describe, expect, it } from 'vitest'
import { errorCodes } from './errors'
import { contract } from './index'
import { publicQuestionSchema } from './public'
import {
  createQuestionSchema,
  MAX_QUESTIONS,
  questionsContract,
  updateQuestionSchema,
} from './questions'

// An edition's questions (docs/specs/0019-edition-faq.md).

const question = { question: 'How do I get in?', answer: 'Through the gate.' }

describe('a question', () => {
  it('is worded in a line of 1 to 200 characters', () => {
    expect(createQuestionSchema.parse({ ...question, question: '  How? ' }).question).toBe('How?')
    for (const wording of ['  ', 'q'.repeat(201), 'Ho‮w?', 'How\ndo I?']) {
      expect(createQuestionSchema.safeParse({ ...question, question: wording }).success).toBe(false)
    }
    expect(createQuestionSchema.safeParse({ ...question, question: 'q'.repeat(200) }).success).toBe(
      true,
    )
  })

  it('is answered in plain text of 1 to 2000 characters, its paragraphs kept', () => {
    expect(
      createQuestionSchema.parse({ ...question, answer: ' First.\r\n\r\nSecond.\n' }).answer,
    ).toBe('First.\n\nSecond.')
    for (const answer of ['', ' \n ', 'a'.repeat(2001), 'Ans‮wer']) {
      expect(createQuestionSchema.safeParse({ ...question, answer }).success).toBe(false)
    }
    expect(createQuestionSchema.safeParse({ ...question, answer: 'a'.repeat(2000) }).success).toBe(
      true,
    )
  })

  it('is added with its wording and answer alone', () => {
    expect(createQuestionSchema.safeParse({ question: 'How?' }).success).toBe(false)
    expect(createQuestionSchema.safeParse({ ...question, hidden: true }).success).toBe(false)
  })

  it('is changed, moved to a place counted from 1, hidden and shown, and nothing else', () => {
    expect(updateQuestionSchema.parse({ position: 2, hidden: true })).toEqual({
      position: 2,
      hidden: true,
    })
    expect(updateQuestionSchema.safeParse({ position: 0 }).success).toBe(false)
    expect(updateQuestionSchema.safeParse({ editionId: 'other' }).success).toBe(false)
  })

  it('is shown to everyone by its wording and answer alone', () => {
    const shown = { id: '7f0c6b0e-3e8a-4d55-9a54-2f6f0a1c9d11', ...question }
    expect(publicQuestionSchema.parse({ ...shown, position: 1, hidden: false })).toEqual(shown)
  })
})

describe('the routes of the questions', () => {
  it('hold the list, its writes and the code of its limit', () => {
    expect(contract.questions).toBe(questionsContract)
    expect(MAX_QUESTIONS).toBe(50)
    expect(errorCodes).toContain('question.limit-reached')
  })
})
