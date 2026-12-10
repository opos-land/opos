import { plural } from '@lingui/core/macro'
import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod, type ListedEdition } from '@opos/contract'
import { isLocale } from '@opos/i18n'
import { cn } from 'cn'
import { MapPin as MapPinIcon } from 'lucide-react'
import { lazy, Suspense, useId, useMemo, useState } from 'react'
import { editionPath } from '../../../shared/config/routes'
import { activeLocale } from '../../../shared/lib/i18n'
import { linkClass, PrefetchLink } from '../../../shared/ui'
import { prefetchEdition } from '../api/prefetch'
import { useConventionTime } from '../hooks/use-convention-time'
import { type MapPin, mapPins } from '../model/map'
import { useListedEditions } from './edition-directory'
import { type MapPinView, type MapWords } from './maplibre-map'

// MapLibre and its worker come only to a visitor whose list has something to put on the map.
const MaplibreMap = lazy(() => import('./maplibre-map'))

/** An edition in a pin's popup: its name leading to its page, and its dates. */
function PopupEdition({ edition }: { edition: ListedEdition }) {
  const time = useConventionTime(edition.tenant.timezone)
  return (
    <li className="flex flex-col gap-0.5">
      <PrefetchLink
        to={editionPath(edition.tenant.slug, edition.slug)}
        prefetch={(client) => prefetchEdition(client, edition.tenant.slug, edition.slug)}
        className={linkClass}
      >
        {edition.name}
      </PrefetchLink>
      <span className="text-muted-foreground text-[0.8125rem]">
        {time.dates(edition.startsAt, edition.endsAt)}
      </span>
    </li>
  )
}

/** A row of the list beside the map on a wide screen: choosing it shows its pin. */
function Row({
  edition,
  chosen,
  onChoose,
}: {
  edition: ListedEdition
  chosen: boolean
  onChoose: () => void
}) {
  const time = useConventionTime(edition.tenant.timezone)
  return (
    <li>
      <button
        type="button"
        aria-pressed={chosen}
        onClick={onChoose}
        className={cn(
          'focus-visible:outline-plate-foreground grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 rounded-[0.875rem] border px-4 py-3.5 text-left',
          chosen
            ? 'bg-background text-foreground border-transparent'
            : 'border-plate-foreground/20 hover:bg-plate-foreground/10',
        )}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="leading-snug font-bold">{edition.name}</span>
          {edition.venueCity && (
            <span
              className={cn(
                'inline-flex items-center gap-[0.3125rem] text-sm',
                chosen ? 'text-muted-foreground' : 'text-plate-foreground/85',
              )}
            >
              <MapPinIcon aria-hidden className="size-3.5 shrink-0" />
              {edition.venueCity}
            </span>
          )}
        </span>
        <span className="text-sm font-bold whitespace-nowrap tabular-nums">
          {time.shortDates(edition.startsAt, edition.endsAt)}
        </span>
      </button>
    </li>
  )
}

/**
 * The editions of the open part of the home page's list on a map, for those whose convention set
 * a point: a pin for each place, labelled with its city and dates, which opens the editions that
 * take place there. A wide screen lists them beside the map, and choosing one shows its pin. A
 * part with no edition on the map shows no map at all.
 */
export function EditionsOnMap({ period }: { period: EditionListPeriod }) {
  const { t, i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const headingId = useId()
  const { editions } = useListedEditions(period)
  const pins = useMemo(() => mapPins(editions), [editions])
  const [chosen, setChosen] = useState<string | null>(null)

  const words = useMemo<MapWords>(
    () => ({
      map: t`Map of the editions`,
      zoomIn: t`Zoom in`,
      zoomOut: t`Zoom out`,
      close: t`Close`,
      credits: t`Who made the map`,
      unsupported: t`This browser cannot draw the map. Every edition on it is also in the list.`,
    }),
    [t],
  )

  const views = useMemo<MapPinView[]>(() => {
    const dates = (edition: ListedEdition) =>
      new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        timeZone: edition.tenant.timezone,
      }).formatRange(new Date(edition.startsAt), new Date(edition.endsAt))
    const view = (pin: MapPin, count = pin.editions.length): MapPinView => ({
      key: pin.key,
      lat: pin.lat,
      lng: pin.lng,
      title: pin.city ?? pin.editions[0]!.name,
      // Under the city, the one edition's name; a pin with no city has it as its title already.
      name: pin.city !== null && pin.editions.length === 1 ? pin.editions[0]!.name : null,
      note:
        pin.editions.length === 1
          ? dates(pin.editions[0]!)
          : plural(count, { one: '# edition', other: '# editions' }),
      popup: (
        <ul className="flex flex-col gap-2.5">
          {pin.editions.map((edition) => (
            <PopupEdition key={edition.id} edition={edition} />
          ))}
        </ul>
      ),
    })
    return pins.map((pin) => view(pin))
  }, [pins, locale])

  const places = pins.length
  if (places === 0) return null
  const pinOf = (edition: ListedEdition) => pins.find((pin) => pin.editions.includes(edition))!.key

  return (
    <section aria-labelledby={headingId} className="page-column pb-8 lg:pb-18">
      <div className="lg:bg-plate lg:text-plate-foreground flex flex-col gap-2.5 lg:gap-7 lg:rounded-3xl lg:p-12">
        <div className="flex flex-col gap-2">
          <h2
            id={headingId}
            className="text-[1.0625rem] leading-snug font-bold lg:text-4xl lg:leading-[1.1] lg:font-extrabold lg:tracking-[-0.02em]"
          >
            <Trans>Conventions on the map</Trans>
          </h2>
          <p className="text-plate-foreground/85 hidden text-[1.0625rem] lg:block">
            <Trans>Choose an edition to show it on the map.</Trans>
          </p>
        </div>
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(18.75rem,23.75rem)_minmax(0,1fr)]">
          <ol className="hidden flex-col gap-2 lg:flex">
            {pins
              .flatMap((pin) => pin.editions)
              .map((edition) => (
                <Row
                  key={edition.id}
                  edition={edition}
                  chosen={chosen === pinOf(edition)}
                  onChoose={() => setChosen(pinOf(edition))}
                />
              ))}
          </ol>
          <div className="relative isolate overflow-hidden rounded-[0.875rem] border lg:rounded-[1.125rem] lg:border-0">
            <Suspense fallback={<div className="opos-map aspect-[4/3] w-full lg:min-h-[30rem]" />}>
              <MaplibreMap
                pins={views}
                chosen={chosen}
                onChoose={setChosen}
                words={words}
                locale={locale}
              />
            </Suspense>
          </div>
        </div>
        <p className="sr-only">
          <Plural
            value={places}
            one="The map shows # place. Each is also in the list above."
            other="The map shows # places. Each is also in the list above."
          />
        </p>
      </div>
    </section>
  )
}
