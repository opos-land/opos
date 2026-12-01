import { describe, expect, it } from 'vitest'
import { questionBody } from './question-form'

// docs/specs/0019-edition-faq.md, Q1 and A1.

describe('the fields of a question', () => {
  it('send the wording trimmed and the answer with its paragraphs, its ends trimmed', () => {
    expect(
      questionBody({
        question: '  How do I get in? ',
        answer: '\n Show the code.\r\n\r\nAt the gate. \n',
      }),
    ).toEqual({
      body: { question: 'How do I get in?', answer: 'Show the code.\n\nAt the gate.' },
    })
  })

  it('name a wording that is empty, too long or over a line', () => {
    for (const question of ['  ', 'q'.repeat(201), 'How\ndo I?']) {
      expect(questionBody({ question, answer: 'Yes.' })).toEqual({ problems: ['question'] })
    }
    expect('body' in questionBody({ question: 'q'.repeat(200), answer: 'Yes.' })).toBe(true)
  })

  it('name an answer that is blank or too long', () => {
    for (const answer of [' \n ', 'a'.repeat(2001)]) {
      expect(questionBody({ question: 'How?', answer })).toEqual({ problems: ['answer'] })
    }
    expect(questionBody({ question: '', answer: '' })).toEqual({
      problems: ['question', 'answer'],
    })
    expect('body' in questionBody({ question: 'How?', answer: 'a'.repeat(2000) })).toBe(true)
  })
})
