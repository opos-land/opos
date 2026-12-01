import { useLingui } from '@lingui/react/macro'
import { type Point } from '@opos/contract'
import { type ReactNode, lazy, Suspense, useMemo } from 'react'
import { activeLocale } from '../../../shared/lib/i18n'

const MaplibrePointMap = lazy(() => import('./maplibre-point-map'))

/** A mark of the map: the venue's pin, or the square of a travel option or a spot. */
export interface MapMarkView {
  key: string
  point: Point
  shape: 'venue' | 'travel' | 'spot'
  /** The icon of its kind; the venue's pin has none. */
  icon: ReactNode
  /** What the mark is, as its tooltip says. */
  label: string
  /** The point being set is the color of a choice; the others may step back. */
  state: 'normal' | 'edited' | 'dimmed'
}

/** The words of the map's own controls, which the panel gives in its language. */
export interface MapWords {
  map: string
  zoomIn: string
  zoomOut: string
  credits: string
  unsupported: string
}

/**
 * The map of an edition's points (docs/specs/0021-edition-map.md, V3 and N4): MapLibre loads only
 * with it. Given `onPick`, a press on the map, or Enter at its centre, picks a point.
 */
export function PointMap({
  marks,
  start,
  onPick,
}: {
  marks: MapMarkView[]
  start: Point | null
  onPick?: (point: Point) => void
}) {
  const { t } = useLingui()
  // A new callback on each render keeps the same words, which a new map would take.
  const picking = onPick !== undefined
  const words = useMemo<MapWords>(
    () => ({
      map: picking
        ? t`Map of the edition. Press the map where the point stands, or move it with the arrow keys and press Enter to set the point at its centre.`
        : t`Map of the edition`,
      zoomIn: t`Zoom in`,
      zoomOut: t`Zoom out`,
      credits: t`Who made the map`,
      unsupported: t`This browser cannot draw the map, so a point cannot be set in it.`,
    }),
    [t, picking],
  )

  // The map takes its column's width up to 800 pixels: wider, it shows more streets than a
  // point needs.
  return (
    <div className="w-full max-w-200">
      <Suspense fallback={<div className="opos-map aspect-[4/3] w-full rounded-lg border" />}>
        <MaplibrePointMap
          marks={marks}
          start={start}
          onPick={onPick}
          words={words}
          locale={activeLocale()}
        />
      </Suspense>
    </div>
  )
}
