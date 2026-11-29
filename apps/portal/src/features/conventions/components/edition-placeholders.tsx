import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { ImageIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { EditionBlock } from './edition-block'

// The parts of an edition's page the API holds nothing for yet: each holds the place of what will
// stand there, drawn as a placeholder and marked `data-placeholder`, until the API says it.

/** A place kept for words the API does not hold yet: what will stand there, on a dashed outline. */
export function Placeholder({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      data-placeholder=""
      className={cn(
        'border-input text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-sm',
        className,
      )}
    >
      {children}
    </p>
  )
}

const GUESTS = 4
const CALLS = 3
const PARTNERS = 6

/** The guests of an edition, each on an index card with their picture and who they are. */
export function GuestsPlaceholder({ id }: { id: string }) {
  return (
    <EditionBlock
      id={id}
      title={<Trans>Guests</Trans>}
      lead={
        <Trans>
          The guests of the edition will stand here, each with the programme items they lead.
        </Trans>
      }
    >
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-x-6">
        {Array.from({ length: GUESTS }, (_, at) => (
          <li key={at} data-placeholder="" className="flex flex-col">
            <span className="index-tab text-muted-foreground">
              <Trans>Guest</Trans>
            </span>
            <div className="index-card flex flex-1 flex-col overflow-hidden">
              <div className="bg-secondary text-muted-foreground flex aspect-square flex-col items-center justify-center gap-1.5 text-xs font-semibold sm:aspect-[4/3]">
                <ImageIcon aria-hidden="true" className="size-6" strokeWidth={1.75} />
                <Trans>Guest’s photo</Trans>
              </div>
              <div className="flex flex-col gap-1 p-3 sm:px-4.5 sm:pt-4 sm:pb-4.5">
                <p className="text-muted-foreground font-extrabold sm:text-lg">
                  <Trans>Guest’s name</Trans>
                </p>
                <p className="text-muted-foreground text-sm">
                  <Trans>Who the guest is</Trans>
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </EditionBlock>
  )
}

/** The calls of an edition, such as for programme items, booths and volunteers. */
export function CallsPlaceholder({ id }: { id: string }) {
  return (
    <EditionBlock
      id={id}
      title={<Trans>Get involved</Trans>}
      lead={
        <Trans>
          Calls for programme items, booths and volunteers will stand here, each with its deadline.
        </Trans>
      }
    >
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-x-6 gap-y-5">
        {Array.from({ length: CALLS }, (_, at) => (
          <li key={at} data-placeholder="" className="flex flex-col">
            <span className="index-tab text-muted-foreground">
              <Trans>Deadline</Trans>
            </span>
            <div className="index-card text-muted-foreground flex flex-1 flex-col gap-2 px-4.5 pt-4 pb-4.5">
              <p className="text-[1.0625rem] font-extrabold">
                <Trans>Call for entries</Trans>
              </p>
              <p>
                <Trans>What the organizers ask for, and until when.</Trans>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </EditionBlock>
  )
}

/** The partners of an edition, by their logos. */
export function PartnersPlaceholder() {
  return (
    <EditionBlock title={<Trans>Partners of the edition</Trans>}>
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:gap-4">
        {Array.from({ length: PARTNERS }, (_, at) => (
          <li
            key={at}
            data-placeholder=""
            className="border-input text-muted-foreground grid h-16 place-items-center rounded-lg border border-dashed px-2 text-center text-xs font-semibold sm:h-18"
          >
            <Trans>Partner’s logo</Trans>
          </li>
        ))}
      </ul>
    </EditionBlock>
  )
}
