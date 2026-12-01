import { type PublicQuestion } from '@opos/contract'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { linkClass } from '../../../shared/ui'
import { answerParagraphs } from '../model/answer'

/**
 * The questions of an edition's FAQ, in the organizers' order (docs/specs/0019-edition-faq.md,
 * D1-D3): each one's wording opens to its answer and closes again, with the keyboard as with a
 * pointer, all closed when the page opens. An answer stands in its paragraphs, its addresses as
 * links that open in a new tab; nothing is fetched from them.
 */
export function EditionQuestions({ questions }: { questions: PublicQuestion[] }) {
  return (
    <div className="divide-border -my-2 flex flex-col divide-y">
      {questions.map((question) => (
        <details key={question.id} className="group">
          <summary
            className={cn(
              'flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3.5',
              'rounded-sm text-[1.0625rem] font-bold outline-none [&::-webkit-details-marker]:hidden',
              'hover:text-primary focus-visible:ring-ring focus-visible:ring-2',
            )}
          >
            <span className="min-w-0">{question.question}</span>
            <ChevronDownIcon
              aria-hidden="true"
              className="text-muted-foreground size-5 shrink-0 group-open:rotate-180 motion-safe:transition-transform"
              strokeWidth={2}
            />
          </summary>
          <div className="flex max-w-prose flex-col gap-3 pb-5">
            {answerParagraphs(question.answer).map((paragraph, at) => (
              <p key={at} className="break-words whitespace-pre-line">
                {paragraph.map((piece, index) =>
                  'url' in piece ? (
                    <a
                      key={index}
                      href={piece.url}
                      className={linkClass}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {piece.url}
                    </a>
                  ) : (
                    <span key={index}>{piece.text}</span>
                  ),
                )}
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  )
}
