import { useLingui } from '@lingui/react/macro'
import { isLocale } from '@opos/i18n'
import { lazy, Suspense, useMemo, useState } from 'react'
import { activeLocale } from '../../../shared/lib/i18n'
import { type MapPinView, type MapWords } from './maplibre-map'

const MaplibreMap = lazy(() => import('./maplibre-map'))

/**
 * The venue of an edition on a map, close up: one pin named with the place and its city, which
 * opens the address. The page names the address beside it, so a browser that cannot draw the map
 * loses nothing.
 */
export function VenueMap({
  lat,
  lng,
  name,
  address,
  city,
}: {
  lat: number
  lng: number
  name: string | null
  address: string | null
  city: string | null
}) {
  const { t, i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const [chosen, setChosen] = useState<string | null>(null)

  const words = useMemo<MapWords>(
    () => ({
      map: t`Map of the venue`,
      zoomIn: t`Zoom in`,
      zoomOut: t`Zoom out`,
      close: t`Close`,
      credits: t`Who made the map`,
      unsupported: t`This browser cannot draw the map. The address is beside it.`,
    }),
    [t],
  )

  const pins = useMemo<MapPinView[]>(() => {
    const lines = [name, address, city].filter((line) => line !== null)
    return [
      {
        key: 'venue',
        lat,
        lng,
        title: name ?? city ?? '',
        name: null,
        note: name === null ? '' : (city ?? ''),
        popup: (
          <address className="flex flex-col not-italic">
            {lines.map((line, at) => (
              <span key={line} className={at === 0 ? 'font-bold' : undefined}>
                {line}
              </span>
            ))}
          </address>
        ),
      },
    ]
  }, [lat, lng, name, address, city])

  return (
    <Suspense fallback={<div className="opos-map aspect-[4/3] w-full sm:aspect-[16/10]" />}>
      <MaplibreMap
        pins={pins}
        chosen={chosen}
        onChoose={setChosen}
        words={words}
        locale={locale}
        close
      />
    </Suspense>
  )
}
