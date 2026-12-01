import { useLingui } from '@lingui/react/macro'
import { type Point } from '@opos/contract'
import { type ReactNode, lazy, Suspense, useMemo, useState } from 'react'
import { Button } from '../../../shared/ui'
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
 * with it. Given `onPick`, a button on the map sets the point where there is none or changes it,
 * and only then does a press on the map, or Enter at its centre, pick one, once; its button or
 * Escape cancels. A press that only moves the map changes nothing.
 */
export function PointMap({
  marks,
  start,
  onPick,
  subject = 'entry',
  pointed = false,
}: {
  marks: MapMarkView[]
  start: Point | null
  onPick?: (point: Point) => void
  /** Whose point the map sets: the venue's, or an entry's on its own page. */
  subject?: 'venue' | 'entry'
  /** Whether that point is set already. */
  pointed?: boolean
}) {
  const { t } = useLingui()
  const [picking, setPicking] = useState(false)
  // The words are set when the map is made: they stay the same while it picks or not.
  const words = useMemo<MapWords>(
    () => ({
      map: t`Map of the edition`,
      zoomIn: t`Zoom in`,
      zoomOut: t`Zoom out`,
      credits: t`Who made the map`,
      unsupported: t`This browser cannot draw the map, so a point cannot be set in it.`,
    }),
    [t],
  )
  const venue = subject === 'venue'
  const label = pointed
    ? venue
      ? t`Change the venue’s point`
      : t`Change the point`
    : venue
      ? t`Set the venue’s point`
      : t`Set the point`

  return (
    <div className="relative w-full max-w-200">
      <Suspense fallback={<div className="opos-map aspect-[4/3] w-full rounded-lg border" />}>
        <MaplibrePointMap
          marks={marks}
          start={start}
          onPick={
            onPick && picking
              ? (point) => {
                  setPicking(false)
                  onPick(point)
                }
              : undefined
          }
          onCancel={() => setPicking(false)}
          words={words}
          locale={activeLocale()}
        />
      </Suspense>
      {onPick && (
        <div className="pointer-events-none absolute top-3 right-3 left-16 flex flex-col items-end gap-2">
          <Button
            type="button"
            variant={picking ? 'outline' : 'default'}
            className="pointer-events-auto shadow-sm"
            onClick={() => setPicking((held) => !held)}
          >
            {picking ? t`Cancel` : label}
          </Button>
          {picking && (
            <p
              role="status"
              className="bg-card text-card-foreground max-w-sm rounded-md border px-3 py-2 text-sm shadow-sm"
            >
              {t`Press the map where the point stands, or move the map with the arrow keys and press Enter to set its centre. Escape cancels.`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
