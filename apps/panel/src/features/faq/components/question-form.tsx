import { Trans, useLingui } from '@lingui/react/macro'
import { type CreateQuestion, MAX_ANSWER_LENGTH, MAX_QUESTION_LENGTH } from '@opos/contract'
import { type ReactNode, useState } from 'react'
import { Button, FormField, Input, Textarea } from '../../../shared/ui'
import { type QuestionFields, type QuestionProblem, questionBody } from '../model/question-form'

/**
 * The wording of a question and its answer, for a new one and for one changed on its own page.
 * The answer is plain text: an empty line starts a paragraph and a web address becomes a link
 * (docs/specs/0019-edition-faq.md, A1-A2), which its hint says.
 */
export function QuestionForm({
  initial,
  pending,
  submitLabel,
  onSubmit,
}: {
  initial: QuestionFields
  pending: boolean
  submitLabel: ReactNode
  onSubmit: (body: CreateQuestion) => void
}) {
  const { t } = useLingui()
  const [fields, setFields] = useState(initial)
  const [problems, setProblems] = useState<QuestionProblem[]>([])
  const wrong = (field: QuestionProblem) => problems.includes(field)
  const set = (changes: Partial<QuestionFields>) => setFields((held) => ({ ...held, ...changes }))
  const length = fields.answer.length
  const max = MAX_ANSWER_LENGTH

  return (
    <form
      noValidate
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const read = questionBody(fields)
        setProblems('problems' in read ? read.problems : [])
        if ('body' in read) onSubmit(read.body)
      }}
    >
      <FormField
        label={t({ message: 'Question', context: 'a question' })}
        hint={t`As a visitor would ask it, such as “Can I come in costume?”.`}
        error={wrong('question') && t`Enter a question of up to 200 characters, on one line.`}
      >
        {(control) => (
          <Input
            {...control}
            value={fields.question}
            maxLength={MAX_QUESTION_LENGTH}
            onChange={(event) => set({ question: event.target.value })}
          />
        )}
      </FormField>
      <FormField
        label={t({ message: 'Answer', context: 'a question' })}
        hint={t`Plain text. An empty line starts a new paragraph, and a web address starting with https:// or http:// becomes a link that opens in a new tab.`}
        error={wrong('answer') && t`Enter an answer of up to 2000 characters.`}
      >
        {(control) => (
          <>
            <Textarea
              {...control}
              rows={8}
              maxLength={MAX_ANSWER_LENGTH}
              value={fields.answer}
              onChange={(event) => set({ answer: event.target.value })}
            />
            <p className="text-muted-foreground text-right text-xs tabular-nums">
              <Trans>
                {length} of {max} characters
              </Trans>
            </p>
          </>
        )}
      </FormField>
      <div>
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
