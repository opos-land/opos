import { useLingui } from '@lingui/react/macro'
import { type Point } from '@opos/contract'
import { isLocale } from '@opos/i18n'
import { lazy, type ReactNode, Suspense, useMemo } from 'react'
import { activeLocale } from '../../../shared/lib/i18n'

const MaplibrePlaceMap = lazy(() => import('./maplibre-place-map'))

/** A mark of the map: the venue's pin, or the square of a travel option or a spot. */
export interface PlaceMarkView {
  key: string
  point: Point
  shape: 'venue' | 'travel' | 'spot'
  /** The icon of its kind; the venue's pin has none. */
  icon: ReactNode
  /** What the mark is, as a screen reader and its tooltip say. */
  label: string
}

/** The words of the map's own controls, which the page gives in its language. */
export interface PlaceMapWords {
  map: string
  zoomIn: string
  zoomOut: string
  credits: string
  unsupported: string
}

/**
 * The venue and the way to it on a map, close up (docs/specs/0021-edition-map.md, D2-D3): a mark
 * is chosen by a press, as its entry in the lists beside it is, and the chosen one is marked.
 * MapLibre loads only with it. The page names everything beside it, so a browser that cannot draw
 * the map loses nothing.
 */
export function PlaceMap({
  marks,
  chosen,
  onChoose,
}: {
  marks: PlaceMarkView[]
  chosen: string | null
  onChoose: (key: string | null) => void
}) {
  const { t, i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const words = useMemo<PlaceMapWords>(
    () => ({
      map: t`Map of the venue and the way to it`,
      zoomIn: t`Zoom in`,
      zoomOut: t`Zoom out`,
      credits: t`Who made the map`,
      unsupported: t`This browser cannot draw the map. The address and the way there are beside it.`,
    }),
    [t],
  )

  return (
    <Suspense
      fallback={<div className="opos-map aspect-[4/3] w-full sm:aspect-[16/9] lg:aspect-[21/9]" />}
    >
      <MaplibrePlaceMap
        marks={marks}
        chosen={chosen}
        onChoose={onChoose}
        words={words}
        locale={locale}
      />
    </Suspense>
  )
}
