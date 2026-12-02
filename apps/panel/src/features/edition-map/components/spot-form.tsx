import { useLingui } from '@lingui/react/macro'
import {
  type CreateSpot,
  type Edition,
  MAX_MAP_DESCRIPTION_LENGTH,
  MAX_MAP_NAME_LENGTH,
  MAX_OPENING_HOURS_LENGTH,
  type Spot,
  type TravelOption,
} from '@opos/contract'
import { type ReactNode, useMemo, useState } from 'react'
import { Button, FormField, Input } from '../../../shared/ui'
import { type SpotFields, type SpotProblem, spotBody } from '../model/map-forms'
import { SPOT_KIND_VIEW } from './kinds'
import { type Edited, KindChoice, PointField, useEditionMarks, useMarkLabel } from './map-parts'
import { PointMap } from './point-map'

/**
 * A spot's kind, name, description and opening hours, and its point, set by a press on the map
 * beside them; a spot stands on a point (docs/specs/0021-edition-map.md, S1-S2, N4). The map
 * starts at the spot's point, else at the venue's, with the edition's other points stepped back.
 */
export function SpotForm({
  id,
  initial,
  edition,
  travelOptions,
  spots,
  pending,
  submitLabel,
  onSubmit,
}: {
  id: string | null
  initial: SpotFields
  edition: Edition
  travelOptions: TravelOption[]
  spots: Spot[]
  pending: boolean
  submitLabel: ReactNode
  onSubmit: (body: CreateSpot) => void
}) {
  const { t, i18n } = useLingui()
  const markLabel = useMarkLabel()
  const [fields, setFields] = useState(initial)
  const [problems, setProblems] = useState<SpotProblem[]>([])
  const wrong = (field: SpotProblem) => problems.includes(field)
  const set = (changes: Partial<SpotFields>) => setFields((held) => ({ ...held, ...changes }))
  const { label, Icon } = SPOT_KIND_VIEW[fields.kind]
  const edited = useMemo<Edited>(
    () => ({
      shape: 'spot',
      id,
      point: fields.point,
      label: markLabel(i18n._(label), fields.name.trim() || t`New spot`),
      icon: <Icon aria-hidden="true" />,
    }),
    [id, fields.point, fields.name, label, Icon, i18n, t, markLabel],
  )
  const marks = useEditionMarks(edition, travelOptions, spots, edited)
  const [start] = useState(
    () =>
      initial.point ??
      (edition.venueLatitude === null || edition.venueLongitude === null
        ? null
        : { latitude: edition.venueLatitude, longitude: edition.venueLongitude }),
  )

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        const read = spotBody(fields)
        setProblems('problems' in read ? read.problems : [])
        if ('body' in read) onSubmit(read.body)
      }}
    >
      <KindChoice
        legend={t`Kind`}
        views={SPOT_KIND_VIEW}
        value={fields.kind}
        onChange={(kind) => set({ kind })}
      />
      <div className="flex flex-wrap gap-6">
        <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <FormField
            label={t`Name`}
            hint={t`As visitors will look for it, such as “Main entrance” or “Hall B: games”.`}
            error={wrong('name') && t`Enter a name of up to 100 characters, on one line.`}
          >
            {(control) => (
              <Input
                {...control}
                value={fields.name}
                maxLength={MAX_MAP_NAME_LENGTH}
                onChange={(event) => set({ name: event.target.value })}
              />
            )}
          </FormField>
          <FormField
            label={t`Description`}
            hint={t`Optional, one sentence, such as how to find it.`}
            error={
              wrong('description') && t`Enter a description of up to 200 characters, on one line.`
            }
          >
            {(control) => (
              <Input
                {...control}
                value={fields.description}
                maxLength={MAX_MAP_DESCRIPTION_LENGTH}
                onChange={(event) => set({ description: event.target.value })}
              />
            )}
          </FormField>
          <FormField
            label={t`Opening hours`}
            hint={t`Optional, as visitors should read them, for example Fri 14:00–22:00, Sat–Sun 9:00–20:00.`}
            error={
              wrong('openingHours') && t`Enter opening hours of up to 100 characters, on one line.`
            }
          >
            {(control) => (
              <Input
                {...control}
                value={fields.openingHours}
                maxLength={MAX_OPENING_HOURS_LENGTH}
                onChange={(event) => set({ openingHours: event.target.value })}
              />
            )}
          </FormField>
        </div>
        <div className="flex min-w-0 flex-[999_1_24rem] flex-col gap-3">
          <PointMap
            marks={marks}
            start={start}
            onPick={(point) => set({ point })}
            pointed={fields.point !== null}
          />
          <PointField
            point={fields.point}
            hint={t`Use the button on the map, then press the map where it stands, and the coordinates fill in.`}
            error={wrong('point') && t`Press the map where the spot stands.`}
          />
        </div>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
