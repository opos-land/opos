import { Trans, useLingui } from '@lingui/react/macro'
import { type PublicEdition, type PublicGettingThere, type TravelOptionKind } from '@opos/contract'
import { cn } from 'cn'
import { Clock, Footprints, Navigation } from 'lucide-react'
import { Fragment, type ReactNode, useMemo, useRef, useState } from 'react'
import { buttonVariants, linkClass } from '../../../shared/ui'
import { SPOT_KIND_VIEW, TRAVEL_OPTION_KIND_VIEW } from './place-kinds'
import { PlaceMap, type PlaceMarkView } from './place-map'

type TravelOptionEntry = PublicGettingThere['travelOptions'][number]
type SpotEntry = PublicGettingThere['spots'][number]

/** The kinds a visitor takes on foot from a stop or a station, or along a route. */
const BY_TRANSPORT: readonly TravelOptionKind[] = ['metro', 'tram', 'bus', 'train', 'route']

/**
 * The way to an edition's venue (docs/specs/0021-edition-map.md, D1-D6): a map of the venue, the
 * travel options and the spots, the address, the way to lead a phone to the venue, the venue's
 * note, the travel options in two groups, the public transport and the routes apart from the car
 * parks and the bike racks, and the spots with their opening hours. Each entry stands beside a
 * tile drawn as its mark on the map; choosing an entry marks its point on the map, and choosing a
 * mark marks its entry. Nothing draws a way to walk or drive.
 */
export function EditionGettingThere({
  edition,
  gettingThere,
}: {
  edition: Pick<
    PublicEdition,
    'venueName' | 'venueAddress' | 'venueCity' | 'venueLatitude' | 'venueLongitude' | 'venueNote'
  >
  gettingThere: PublicGettingThere
}) {
  const { t, i18n } = useLingui()
  // The kind, then the name, in one message a translator can reorder.
  const markLabel = (kind: string, name: string) =>
    t({ message: `${kind}: ${name}`, context: 'a mark on the map' })
  const [chosen, setChosen] = useState<string | null>(null)
  const { venueName, venueAddress, venueCity, venueLatitude, venueLongitude, venueNote } = edition
  const venue = [venueName, venueAddress, venueCity].filter((part) => part !== null)
  const point =
    venueLatitude !== null && venueLongitude !== null
      ? { latitude: venueLatitude, longitude: venueLongitude }
      : null
  const { travelOptions, spots } = gettingThere
  const transport = travelOptions.filter((option) => BY_TRANSPORT.includes(option.kind))
  const byCar = travelOptions.filter((option) => !BY_TRANSPORT.includes(option.kind))

  const marks = useMemo<PlaceMarkView[]>(() => {
    const placed: PlaceMarkView[] = []
    if (point) {
      placed.push({
        key: 'venue',
        point,
        shape: 'venue',
        icon: null,
        label: venueName ?? venueCity ?? t`The venue`,
      })
    }
    for (const option of travelOptions) {
      if (!option.point) continue
      const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[option.kind]
      placed.push({
        key: `travel-${option.id}`,
        point: option.point,
        shape: 'travel',
        icon: <Icon aria-hidden="true" />,
        label: markLabel(i18n._(label), option.name),
      })
    }
    for (const spot of spots) {
      const { label, Icon } = SPOT_KIND_VIEW[spot.kind]
      placed.push({
        key: `spot-${spot.id}`,
        point: spot.point,
        shape: 'spot',
        icon: <Icon aria-hidden="true" />,
        label: markLabel(i18n._(label), spot.name),
      })
    }
    return placed
    // The point is new on each render; its two numbers are what it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueLatitude, venueLongitude, venueName, venueCity, travelOptions, spots, i18n, t])

  // A choice in the lists below the map brings the map back into view when it has scrolled away,
  // so that its marked point is seen; a choice on the map is in view already.
  const frame = useRef<HTMLDivElement>(null)
  const chooseEntry = (key: string) => {
    setChosen(key)
    const element = frame.current
    if (!element) return
    const { top, bottom, height } = element.getBoundingClientRect()
    if (Math.min(bottom, window.innerHeight) - Math.max(top, 0) >= height / 2) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    element.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  }

  const travelEntry = (option: TravelOptionEntry) => (
    <TravelOptionItem
      key={option.id}
      option={option}
      chosen={chosen === `travel-${option.id}`}
      onChoose={() => chooseEntry(`travel-${option.id}`)}
    />
  )
  const groups = [
    transport.length > 0 && (
      <Group key="transport" title={<Trans>Public transport</Trans>}>
        {transport.map(travelEntry)}
      </Group>
    ),
    byCar.length > 0 && (
      <Group key="car" title={<Trans>By car and bike</Trans>}>
        {byCar.map(travelEntry)}
      </Group>
    ),
    spots.length > 0 && (
      <Group key="spots" title={<Trans>On site</Trans>}>
        {spots.map((spot) => (
          <SpotItem
            key={spot.id}
            spot={spot}
            chosen={chosen === `spot-${spot.id}`}
            onChoose={() => chooseEntry(`spot-${spot.id}`)}
          />
        ))}
      </Group>
    ),
  ].filter((group) => group !== false)
  const [lead, ...rest] = groups
  const told = venue.length > 0 || point !== null || venueNote !== null

  // On a phone: the venue and the way to lead the phone there, the map, then the lists. On a wide
  // screen the map spans the part above three columns: the venue, then the lists in two.
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-3">
      {told && (
        <div className="flex min-w-0 flex-col gap-5">
          {venue.length > 0 && (
            <address className="flex flex-col gap-0.5 not-italic">
              {venue.map((part, at) => (
                <span
                  key={part}
                  className={
                    at === 0 ? 'text-xl leading-tight font-extrabold text-balance' : undefined
                  }
                >
                  {part}
                </span>
              ))}
            </address>
          )}
          {point && (
            <div className="flex flex-col items-start gap-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`}
                className={cn(buttonVariants(), 'h-11 w-full gap-2 px-5 sm:w-auto lg:w-full')}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation aria-hidden="true" className="size-4" />
                <Trans>Take me there</Trans>
              </a>
              <a
                href={`https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=17/${point.latitude}/${point.longitude}`}
                className={cn(linkClass, 'inline-flex min-h-11 items-center text-sm')}
                target="_blank"
                rel="noreferrer"
              >
                <Trans>Open in OpenStreetMap</Trans>
              </a>
            </div>
          )}
          {venueNote && (
            <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-line">
              {venueNote}
            </p>
          )}
        </div>
      )}
      {marks.length > 0 && (
        <div
          ref={frame}
          className="min-w-0 scroll-mt-24 overflow-hidden rounded-lg lg:order-first lg:col-span-3"
        >
          <PlaceMap marks={marks} chosen={chosen} onChoose={setChosen} />
        </div>
      )}
      {lead && (
        <div
          className={cn(
            'grid min-w-0 gap-x-10 gap-y-8 sm:grid-cols-2',
            told ? 'lg:col-span-2' : 'lg:col-span-3',
          )}
        >
          <div className="flex min-w-0 flex-col gap-8">{lead}</div>
          {rest.length > 0 && <div className="flex min-w-0 flex-col gap-8">{rest}</div>}
        </div>
      )}
    </div>
  )
}

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-extrabold">{title}</h3>
      <ul className="-mx-2 flex flex-col gap-0.5">{children}</ul>
    </div>
  )
}

/**
 * The tile of an entry, drawn as its mark on the map is: outlined for a travel option, filled for
 * a spot, the color of a choice when chosen, and dashed for a travel option with no point, which
 * the map does not show.
 */
function MarkTile({
  shape,
  placed,
  chosen,
  children,
}: {
  shape: 'travel' | 'spot'
  placed: boolean
  chosen: boolean
  children: ReactNode
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-[7px] border-2 transition-colors [&>svg]:size-4',
        !placed && 'text-muted-foreground border-foreground/25 border-dashed',
        placed &&
          !chosen &&
          (shape === 'travel'
            ? 'border-primary bg-card text-primary'
            : 'border-primary bg-primary text-primary-foreground'),
        chosen && 'border-highlight-foreground bg-highlight text-highlight-foreground',
      )}
    >
      {children}
    </span>
  )
}

/** An entry with a point is a button that chooses it; one with none says what it is alone. */
function Entry({
  chosen,
  onChoose,
  choosable,
  children,
}: {
  chosen: boolean
  onChoose: () => void
  choosable: boolean
  children: ReactNode
}) {
  const shape = 'flex w-full items-start gap-3 rounded-lg p-2 text-left'
  return (
    <li>
      {choosable ? (
        <button
          type="button"
          aria-pressed={chosen}
          onClick={onChoose}
          className={cn(
            shape,
            'hover:bg-secondary focus-visible:ring-ring/50 min-h-11 transition-colors outline-none focus-visible:ring-3',
            chosen && 'bg-tint hover:bg-tint',
          )}
        >
          {children}
        </button>
      ) : (
        <div className={shape}>{children}</div>
      )}
    </li>
  )
}

/** The words of an entry beside its tile: its name, what it is, and more below. */
const ENTRY_TEXT = 'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 pt-1'

function TravelOptionItem({
  option,
  chosen,
  onChoose,
}: {
  option: TravelOptionEntry
  chosen: boolean
  onChoose: () => void
}) {
  const { t, i18n } = useLingui()
  const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[option.kind]
  const minutes = option.walkMinutes
  const placed = option.point !== null
  return (
    <Entry chosen={chosen} onChoose={onChoose} choosable={placed}>
      <MarkTile shape="travel" placed={placed} chosen={chosen}>
        <Icon />
      </MarkTile>
      <span className={ENTRY_TEXT}>
        <span className="leading-snug font-bold">{option.name}</span>{' '}
        <span className="text-muted-foreground col-span-full flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          {i18n._(label)}
          {option.lines.map((line) => (
            <Fragment key={line}>
              {' '}
              <span className="border-primary text-primary rounded-md border px-1.5 text-xs leading-5 font-bold tabular-nums">
                {line}
              </span>
            </Fragment>
          ))}
        </span>{' '}
        {minutes !== null && (
          <span className="text-muted-foreground col-start-2 row-start-1 flex items-center gap-1 self-start leading-snug text-sm whitespace-nowrap tabular-nums">
            <Footprints aria-hidden="true" className="size-3.5" />
            <span aria-hidden="true">{t({ message: `${minutes} min`, context: 'a walk' })}</span>
            <span className="sr-only">
              <Trans>{minutes} min walk</Trans>
            </span>
          </span>
        )}{' '}
        {option.description && (
          <span className="col-span-full text-sm leading-relaxed">{option.description}</span>
        )}
      </span>
    </Entry>
  )
}

function SpotItem({
  spot,
  chosen,
  onChoose,
}: {
  spot: SpotEntry
  chosen: boolean
  onChoose: () => void
}) {
  const { i18n } = useLingui()
  const { label, Icon } = SPOT_KIND_VIEW[spot.kind]
  return (
    <Entry chosen={chosen} onChoose={onChoose} choosable>
      <MarkTile shape="spot" placed chosen={chosen}>
        <Icon />
      </MarkTile>
      <span className={ENTRY_TEXT}>
        <span className="leading-snug font-bold">{spot.name}</span>{' '}
        <span className="text-muted-foreground col-span-full text-sm">{i18n._(label)}</span>{' '}
        {spot.openingHours && (
          <span className="col-span-full flex items-center gap-1.5 text-sm tabular-nums">
            <Clock aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
            {spot.openingHours}
          </span>
        )}{' '}
        {spot.description && (
          <span className="text-muted-foreground col-span-full text-sm leading-relaxed">
            {spot.description}
          </span>
        )}
      </span>
    </Entry>
  )
}
