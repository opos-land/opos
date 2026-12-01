import { useLingui } from '@lingui/react/macro'
import {
  type CreateTravelOption,
  type Edition,
  MAX_MAP_DESCRIPTION_LENGTH,
  MAX_MAP_NAME_LENGTH,
  type Spot,
  type TravelOption,
} from '@opos/contract'
import { type ReactNode, useMemo, useState } from 'react'
import { Button, FormField, Input } from '../../../shared/ui'
import {
  isLined,
  type TravelOptionFields,
  type TravelOptionProblem,
  travelOptionBody,
} from '../model/map-forms'
import { TRAVEL_OPTION_KIND_VIEW } from './kinds'
import { type Edited, KindChoice, PointField, useEditionMarks, useMarkLabel } from './map-parts'
import { PointMap } from './point-map'

/**
 * A travel option's kind, name, lines, walk and description, and its point, set by a press on the
 * map beside them (docs/specs/0021-edition-map.md, T1-T3, N4). A route asks for no lines and no
 * point, a car park and bike racks for no lines. The map starts at the option's point, else at the
 * venue's, with the edition's other points stepped back.
 */
export function TravelOptionForm({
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
  initial: TravelOptionFields
  edition: Edition
  travelOptions: TravelOption[]
  spots: Spot[]
  pending: boolean
  submitLabel: ReactNode
  onSubmit: (body: CreateTravelOption) => void
}) {
  const { t, i18n } = useLingui()
  const markLabel = useMarkLabel()
  const [fields, setFields] = useState(initial)
  const [problems, setProblems] = useState<TravelOptionProblem[]>([])
  const wrong = (field: TravelOptionProblem) => problems.includes(field)
  const set = (changes: Partial<TravelOptionFields>) =>
    setFields((held) => ({ ...held, ...changes }))
  const pointed = fields.kind !== 'route'
  const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[fields.kind]
  const edited = useMemo<Edited>(
    () => ({
      shape: 'travel',
      id,
      point: pointed ? fields.point : null,
      label: markLabel(i18n._(label), fields.name.trim() || t`New travel option`),
      icon: <Icon aria-hidden="true" />,
    }),
    [id, pointed, fields.point, fields.name, label, Icon, i18n, t, markLabel],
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
        const read = travelOptionBody(fields)
        setProblems('problems' in read ? read.problems : [])
        if ('body' in read) onSubmit(read.body)
      }}
    >
      <KindChoice
        legend={t`Kind`}
        views={TRAVEL_OPTION_KIND_VIEW}
        value={fields.kind}
        onChange={(kind) => set({ kind })}
      />
      {fields.kind === 'route' && (
        <p className="text-muted-foreground -mt-4 max-w-2xl text-sm">
          {t`A route is the way from a place visitors know, such as the main station. It has no point of its own.`}
        </p>
      )}
      <div className="flex flex-wrap gap-6">
        <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <FormField
            label={t`Name`}
            hint={t`The stop, the station or the car park as signs name it, or where a route starts from.`}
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
          {isLined(fields.kind) && (
            <FormField
              label={t`Lines`}
              hint={t`Parted by commas or spaces, for example 3, 9, 24. Up to 12 lines.`}
              error={wrong('lines') && t`Enter up to 12 lines of up to 10 characters each.`}
            >
              {(control) => (
                <Input
                  {...control}
                  value={fields.lines}
                  onChange={(event) => set({ lines: event.target.value })}
                />
              )}
            </FormField>
          )}
          <FormField
            label={t`Walk to the venue`}
            hint={t`In minutes. Optional.`}
            error={wrong('walkMinutes') && t`Enter whole minutes, from 1 to 120.`}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                className="max-w-32"
                value={fields.walkMinutes}
                onChange={(event) => set({ walkMinutes: event.target.value })}
              />
            )}
          </FormField>
          <FormField
            label={t`Description`}
            hint={t`Optional, one sentence, such as which way to get off.`}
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
        </div>
        {pointed && (
          <div className="flex min-w-0 flex-[999_1_24rem] flex-col gap-3">
            <PointMap
              marks={marks}
              start={start}
              onPick={(point) => set({ point })}
              pointed={fields.point !== null}
            />
            <PointField
              point={fields.point}
              onClear={() => set({ point: null })}
              hint={t`Use the button on the map, then press the map where it stands, and the coordinates fill in. Without a point, it stands in the list alone.`}
            />
          </div>
        )}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
