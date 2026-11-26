import { Trans } from '@lingui/react/macro'
import { type PublicEdition } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { buttonVariants } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'
import { EditionScale } from './edition-scale'

/** A button on the plate: a phone's target, and a focus ring the plate's blue does not swallow. */
const onPlate = 'h-11 px-5 text-base focus-visible:border-highlight focus-visible:ring-highlight/50'

/**
 * What an edition's page opens on: its days on a scale, its name, when it takes place in the
 * convention's time zone, where, and the way on to its programme and its shop. An edition with
 * no venue set says nothing of a place.
 */
export function EditionPlate({
  edition,
  timeZone,
  editionPath,
}: {
  edition: PublicEdition
  timeZone: string
  editionPath: string
}) {
  const time = useConventionTime(timeZone)
  const venue = [edition.venueName, edition.venueAddress, edition.venueCity].filter(
    (part) => part !== null,
  )

  return (
    <header className="plate-grid bg-plate text-plate-foreground -mx-4 flex flex-col gap-5 px-4 pt-2 pb-6 sm:mx-0 sm:mt-6 sm:rounded-xl sm:px-6">
      <EditionScale edition={edition} timeZone={timeZone} />
      <h1 className="font-heading text-4xl leading-none font-semibold text-balance">
        {edition.name}
      </h1>
      <dl className="flex flex-col gap-1">
        <div>
          <dt className="sr-only">
            <Trans>When</Trans>
          </dt>
          <dd>{time.dates(edition.startsAt, edition.endsAt)}</dd>
        </div>
        {venue.length > 0 && (
          <div>
            <dt className="sr-only">
              <Trans>Where</Trans>
            </dt>
            <dd>
              <address className="flex flex-col not-italic">
                {venue.map((part) => (
                  <span key={part}>{part}</span>
                ))}
              </address>
            </dd>
          </div>
        )}
      </dl>
      <div className="flex flex-wrap gap-3">
        <Link
          to={`${editionPath}/program`}
          className={cn(
            buttonVariants(),
            onPlate,
            'bg-highlight text-highlight-foreground hover:bg-highlight/85',
          )}
        >
          <Trans>See the programme</Trans>
        </Link>
        <Link
          to={`${editionPath}/shop`}
          className={cn(
            buttonVariants({ variant: 'outline' }),
            onPlate,
            'border-plate-foreground/60 text-plate-foreground hover:bg-plate-foreground/10 hover:text-plate-foreground dark:border-plate-foreground/60 dark:hover:bg-plate-foreground/10 bg-transparent dark:bg-transparent',
          )}
        >
          <Trans>Go to the shop</Trans>
        </Link>
      </div>
    </header>
  )
}
