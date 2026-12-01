import { Trans, useLingui } from '@lingui/react/macro'
import { type PublicEdition, type PublicGettingThere, type TravelOptionKind } from '@opos/contract'
import { cn } from 'cn'
import { type ReactNode, useMemo, useState } from 'react'
import { buttonVariants, linkClass } from '../../../shared/ui'
import { SPOT_KIND_VIEW, TRAVEL_OPTION_KIND_VIEW } from './place-kinds'
import { PlaceMap, type PlaceMarkView } from './place-map'

type TravelOptionEntry = PublicGettingThere['travelOptions'][number]
type SpotEntry = PublicGettingThere['spots'][number]

/** The kinds a visitor takes on foot from a stop or a station, or along a route. */
const BY_TRANSPORT: readonly TravelOptionKind[] = ['metro', 'tram', 'bus', 'train', 'route']

/**
 * The way to an edition's venue (docs/specs/0021-edition-map.md, D1-D6): a map of the venue, the
 * travel options and the spots, the address, the way to lead a phone to the venue, the travel
 * options in two groups, the public transport and the routes apart from the car parks and the
 * bike racks, the venue's note and the spots with their opening hours. Choosing an entry marks its
 * point on the map, and choosing a mark marks its entry. Nothing draws a way to walk or drive.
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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:flex-wrap lg:gap-x-10">
        {marks.length > 0 && (
          <div className="min-w-0 overflow-hidden rounded-lg lg:flex-[999_1_30rem]">
            <PlaceMap marks={marks} chosen={chosen} onChoose={setChosen} />
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-5 lg:flex-[1_1_20rem]">
          {venue.length > 0 && (
            <address className="flex flex-col not-italic">
              {venue.map((part, at) => (
                <span key={part} className={at === 0 ? 'text-lg font-extrabold' : undefined}>
                  {part}
                </span>
              ))}
            </address>
          )}
          {point && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`}
                className={cn(buttonVariants(), 'h-11 w-full px-5 sm:w-auto')}
                target="_blank"
                rel="noreferrer"
              >
                <Trans>Take me there</Trans>
              </a>
              <a
                href={`https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=17/${point.latitude}/${point.longitude}`}
                className={cn(linkClass, 'inline-flex min-h-11 items-center')}
                target="_blank"
                rel="noreferrer"
              >
                <Trans>Open in OpenStreetMap</Trans>
              </a>
            </div>
          )}
          {transport.length > 0 && (
            <Group title={<Trans>Public transport</Trans>}>
              {transport.map((option) => (
                <TravelOptionItem
                  key={option.id}
                  option={option}
                  chosen={chosen === `travel-${option.id}`}
                  onChoose={() => setChosen(`travel-${option.id}`)}
                />
              ))}
            </Group>
          )}
          {byCar.length > 0 && (
            <Group title={<Trans>By car and bike</Trans>}>
              {byCar.map((option) => (
                <TravelOptionItem
                  key={option.id}
                  option={option}
                  chosen={chosen === `travel-${option.id}`}
                  onChoose={() => setChosen(`travel-${option.id}`)}
                />
              ))}
            </Group>
          )}
          {venueNote && (
            <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm whitespace-pre-line">
              {venueNote}
            </p>
          )}
        </div>
      </div>
      {spots.length > 0 && (
        <Group title={<Trans>On site</Trans>} grid>
          {spots.map((spot) => (
            <SpotItem
              key={spot.id}
              spot={spot}
              chosen={chosen === `spot-${spot.id}`}
              onChoose={() => setChosen(`spot-${spot.id}`)}
            />
          ))}
        </Group>
      )}
    </div>
  )
}

function Group({
  title,
  grid = false,
  children,
}: {
  title: ReactNode
  grid?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-extrabold">{title}</h3>
      <ul
        className={cn(
          'flex flex-col gap-1',
          grid && 'sm:grid sm:grid-cols-2 sm:gap-2 lg:grid-cols-3',
        )}
      >
        {children}
      </ul>
    </div>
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
  const shape = 'flex w-full gap-3 rounded-lg px-3 py-2.5 text-left'
  return (
    <li>
      {choosable ? (
        <button
          type="button"
          aria-pressed={chosen}
          onClick={onChoose}
          className={cn(
            shape,
            'hover:bg-secondary focus-visible:ring-ring/50 min-h-11 outline-none focus-visible:ring-3',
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

function TravelOptionItem({
  option,
  chosen,
  onChoose,
}: {
  option: TravelOptionEntry
  chosen: boolean
  onChoose: () => void
}) {
  const { i18n } = useLingui()
  const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[option.kind]
  const minutes = option.walkMinutes
  return (
    <Entry chosen={chosen} onChoose={onChoose} choosable={option.point !== null}>
      <Icon aria-hidden="true" className="text-primary mt-0.5 size-5 shrink-0" />
      <span className="flex min-w-0 flex-col gap-1">
        <span>
          <span className="text-muted-foreground text-sm">{i18n._(label)}</span>{' '}
          <span className="font-bold">{option.name}</span>
          {minutes !== null && (
            <>
              {' · '}
              <span className="text-muted-foreground text-sm tabular-nums">
                <Trans>{minutes} min walk</Trans>
              </span>
            </>
          )}
        </span>
        {option.lines.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {option.lines.map((line) => (
              <span
                key={line}
                className="border-primary text-primary rounded-md border px-1.5 text-xs font-bold tabular-nums"
              >
                {line}
              </span>
            ))}
          </span>
        )}
        {option.description && <span className="text-sm">{option.description}</span>}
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
      <Icon aria-hidden="true" className="text-primary mt-0.5 size-5 shrink-0" />
      <span className="flex min-w-0 flex-col gap-1">
        <span>
          <span className="text-muted-foreground text-sm">{i18n._(label)}</span>{' '}
          <span className="font-bold">{spot.name}</span>
        </span>
        {spot.openingHours && <span className="text-sm tabular-nums">{spot.openingHours}</span>}
        {spot.description && (
          <span className="text-muted-foreground text-sm">{spot.description}</span>
        )}
      </span>
    </Entry>
  )
}
