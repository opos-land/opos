import { useLingui } from '@lingui/react/macro'
import { type Edition, type Point, type Spot, type TravelOption } from '@opos/contract'
import { type MessageDescriptor } from '@lingui/core'
import { type LucideIcon } from 'lucide-react'
import { type ReactNode, useCallback, useId, useMemo } from 'react'
import { Button } from '../../../shared/ui'
import { formatPoint } from '../model/map-forms'
import { SPOT_KIND_VIEW, TRAVEL_OPTION_KIND_VIEW } from './kinds'
import { type MapMarkView } from './point-map'

/**
 * A choice of one kind among pills, each a radio button: the chosen one is the color of a choice.
 * The keyboard moves among them with the arrow keys, as among any radio buttons.
 */
export function KindChoice<K extends string>({
  legend,
  views,
  value,
  onChange,
}: {
  legend: ReactNode
  views: Record<K, { label: MessageDescriptor; Icon: LucideIcon }>
  value: K
  onChange: (kind: K) => void
}) {
  const { i18n } = useLingui()
  const name = useId()
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(views) as K[]).map((kind) => {
          const { label, Icon } = views[kind]
          return (
            <label
              key={kind}
              className="border-input bg-card has-[:checked]:border-highlight-foreground has-[:checked]:bg-highlight has-[:checked]:text-highlight-foreground has-[:focus-visible]:ring-ring/50 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold has-[:focus-visible]:ring-3"
            >
              <input
                type="radio"
                name={name}
                value={kind}
                checked={value === kind}
                onChange={() => onChange(kind)}
                className="sr-only"
              />
              <Icon aria-hidden="true" className="size-4" />
              {i18n._(label)}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * The point a press on the map set, which nobody types (docs/specs/0021-edition-map.md, V3): its
 * coordinates, or that there is none, and the way to take it off the map.
 */
export function PointField({
  point,
  onClear,
  hint,
  error,
}: {
  point: Point | null
  onClear?: () => void
  hint: ReactNode
  error?: ReactNode
}) {
  const { t } = useLingui()
  const id = useId()
  return (
    <div className="flex flex-col gap-2" data-invalid={error ? true : undefined}>
      <span id={`${id}-label`} className="text-sm font-medium">
        {t`Point on the map`}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <output
          aria-labelledby={`${id}-label`}
          aria-describedby={[`${id}-hint`, error ? `${id}-error` : null].filter(Boolean).join(' ')}
          className="bg-muted min-h-9 rounded-md px-3 py-2 text-sm tabular-nums"
        >
          {point ? formatPoint(point) : t`No point yet`}
        </output>
        {point && onClear && (
          <Button type="button" variant="outline" onClick={onClear}>
            {t`Remove the point`}
          </Button>
        )}
      </div>
      <p id={`${id}-hint`} className="text-muted-foreground text-sm">
        {hint}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  )
}

/** What a mark says it is: the kind, then the name, in one message a translator can reorder. */
export function useMarkLabel() {
  const { t } = useLingui()
  return useCallback(
    (kind: string, name: string) =>
      t({ message: `${kind}: ${name}`, context: 'a mark on the map' }),
    [t],
  )
}

/** What is being set on the map: the venue's point, or a travel option's or a spot's. */
export type Edited =
  | { shape: 'venue'; point: Point | null }
  | {
      shape: 'travel' | 'spot'
      id: string | null
      point: Point | null
      label: string
      icon: ReactNode
    }
  | null

/**
 * The marks of an edition's map: the venue's pin, the travel options outlined and the spots filled
 * (D2), the one being set the color of a choice and, on an entry's own page, the others stepped
 * back (N4). An entry with no point has no mark.
 */
export function useEditionMarks(
  edition: Pick<Edition, 'venueName' | 'venueCity' | 'venueLatitude' | 'venueLongitude'>,
  travelOptions: TravelOption[],
  spots: Spot[],
  edited: Edited,
): MapMarkView[] {
  const { t, i18n } = useLingui()
  const markLabel = useMarkLabel()
  return useMemo(() => {
    const rest = edited !== null && edited.shape !== 'venue' ? 'dimmed' : 'normal'
    const marks: MapMarkView[] = []
    const venue =
      edited?.shape === 'venue'
        ? edited.point
        : edition.venueLatitude === null || edition.venueLongitude === null
          ? null
          : { latitude: edition.venueLatitude, longitude: edition.venueLongitude }
    if (venue) {
      marks.push({
        key: 'venue',
        point: venue,
        shape: 'venue',
        icon: null,
        label: edition.venueName ?? edition.venueCity ?? t`The venue`,
        state: edited?.shape === 'venue' ? 'edited' : rest,
      })
    }
    for (const option of travelOptions) {
      if (edited?.shape === 'travel' && edited.id === option.id) continue
      if (!option.point) continue
      const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[option.kind]
      marks.push({
        key: `travel-${option.id}`,
        point: option.point,
        shape: 'travel',
        icon: <Icon aria-hidden="true" />,
        label: markLabel(i18n._(label), option.name),
        state: rest,
      })
    }
    for (const spot of spots) {
      if (edited?.shape === 'spot' && edited.id === spot.id) continue
      const { label, Icon } = SPOT_KIND_VIEW[spot.kind]
      marks.push({
        key: `spot-${spot.id}`,
        point: spot.point,
        shape: 'spot',
        icon: <Icon aria-hidden="true" />,
        label: markLabel(i18n._(label), spot.name),
        state: rest,
      })
    }
    if (edited && edited.shape !== 'venue' && edited.point) {
      marks.push({
        key: 'edited',
        point: edited.point,
        shape: edited.shape,
        icon: edited.icon,
        label: edited.label,
        state: 'edited',
      })
    }
    return marks
  }, [edition, travelOptions, spots, edited, t, i18n, markLabel])
}
