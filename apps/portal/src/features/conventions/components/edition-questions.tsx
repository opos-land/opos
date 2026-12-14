import { type PublicQuestion } from '@opos/contract'
import { cn } from 'cn'
import { ExpandIcon, FormattedText } from '../../../shared/ui'

/**
 * The questions of an edition's FAQ, in the organizers' order (docs/specs/0019-edition-faq.md,
 * D1-D3): each one's wording opens to its answer and closes again, with the keyboard as with a
 * pointer, all closed when the page opens. An answer stands formatted as the organizers wrote it
 * (docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md), its links opening
 * in a new tab; nothing is fetched from them.
 */
export function EditionQuestions({ questions }: { questions: PublicQuestion[] }) {
  return (
    <div className="divide-border -my-2 flex flex-col divide-y">
      {questions.map((question) => (
        <details key={question.id} className="group">
          <summary
            className={cn(
              'flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3.5',
              'text-heading rounded-sm outline-none [&::-webkit-details-marker]:hidden',
              'hover:text-primary focus-visible:ring-ring focus-visible:ring-2',
            )}
          >
            <span className="min-w-0">{question.question}</span>
            <ExpandIcon className="text-muted-foreground size-5 rotate-90 group-open:-rotate-90 motion-safe:transition-transform" />
          </summary>
          <FormattedText text={question.answer} className="max-w-prose pb-5" />
        </details>
      ))}
    </div>
  )
}
