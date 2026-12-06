import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Edition, MAX_VENUE_NOTE_LENGTH, type Spot, type TravelOption } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { Fragment, type ReactNode, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  Button,
  buttonVariants,
  ChartSkeleton,
  ErrorMessage,
  FormField,
  Input,
  LinkRow,
  Loading,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  RowLink,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
  Textarea,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  editionsKey,
  setVenueOptions,
  spotsKey,
  spotsOptions,
  travelOptionsKey,
  travelOptionsOptions,
  updateSpotOptions,
  updateTravelOptionOptions,
} from '../api/edition-map'
import { SPOT_KIND_VIEW, TRAVEL_OPTION_KIND_VIEW } from '../components/kinds'
import { type Edited, PointField, useEditionMarks } from '../components/map-parts'
import { PointMap } from '../components/point-map'
import { type VenueFields, type VenueProblem, venueBody, venueFields } from '../model/map-forms'

/**
 * The map of an edition (`/editions/:editionSlug/map`): its venue, set beside a map of every point
 * of the edition, and its travel options and spots, each in a table in the order the edition's
 * page shows them (docs/specs/0021-edition-map.md, V1-V3, N1-N3). A member who may change them
 * sets the venue here, moves an entry in its row and opens its own page to change it. Reading
 * needs editionPage>=read in the edition, changing editionPage=write.
 */
export function MapPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`Map`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).editionPage : 'none'
  const canRead = atLeast(level, 'read')
  const travelOptions = useQuery({
    ...travelOptionsOptions(api, edition?.id ?? ''),
    enabled: canRead,
  })
  const spots = useQuery({ ...spotsOptions(api, edition?.id ?? ''), enabled: canRead })

  if (isPending)
    return (
      <PageSkeleton title={<Trans>Map</Trans>} description>
        <Section title={<Trans>Venue</Trans>}>
          <ChartSkeleton />
        </Section>
        <Section title={<Trans>Travel options</Trans>}>
          <TableSkeleton columns={4} />
        </Section>
        <Section title={<Trans>Spots</Trans>}>
          <TableSkeleton columns={3} />
        </Section>
      </PageSkeleton>
    )
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canRead) return <NoPermissionView />

  const canWrite = atLeast(level, 'write')
  const base = `/${tenant.slug}/editions/${edition.slug}/map`
  // The waits of the two lists are one: while either shows, the page announces it once.
  const Wait = travelOptions.isPending || spots.isPending ? Loading : Fragment
  return (
    <>
      <PageHeader title={<Trans>Map</Trans>} description={edition.name} />
      <p className="max-w-3xl text-sm">
        <Trans>
          The venue, the travel options and the spots stand in the part Getting there of the
          edition’s page, on a map and in lists. The venue shows on the portal’s home page map too.
        </Trans>
      </p>
      <Section title={<Trans>Venue</Trans>}>
        <VenueForm
          key={JSON.stringify(venueFields(edition))}
          edition={edition}
          travelOptions={travelOptions.data ?? []}
          spots={spots.data ?? []}
          canWrite={canWrite}
        />
      </Section>
      <Wait>
        <Section title={<Trans>Travel options</Trans>}>
          <Lead
            text={
              <Trans>
                Stops, stations, car parks, bike racks and routes from places visitors know, in the
                order the edition’s page lists them.
              </Trans>
            }
            action={
              canWrite && (
                <Link to={`${base}/travel-options/new`} className={buttonVariants()}>
                  <PlusIcon data-icon="inline-start" />
                  <Trans>New travel option</Trans>
                </Link>
              )
            }
          />
          {travelOptions.isPending ? (
            <Loading>
              <TableSkeleton columns={canWrite ? 5 : 4} />
            </Loading>
          ) : travelOptions.isError ? (
            <ErrorMessage error={travelOptions.error} />
          ) : travelOptions.data.length === 0 ? (
            <p className="text-sm">
              <Trans>The edition has no travel options yet.</Trans>
            </p>
          ) : (
            <TravelOptionsTable
              editionId={edition.id}
              travelOptions={travelOptions.data}
              base={canWrite ? `${base}/travel-options` : undefined}
            />
          )}
        </Section>
        <Section title={<Trans>Spots</Trans>}>
          <Lead
            text={
              <Trans>
                Entrances, the ticket desk, other buildings and the sleeping room, each on its point
                and with its opening hours.
              </Trans>
            }
            action={
              canWrite && (
                <Link to={`${base}/spots/new`} className={buttonVariants()}>
                  <PlusIcon data-icon="inline-start" />
                  <Trans>New spot</Trans>
                </Link>
              )
            }
          />
          {spots.isPending ? (
            <Loading>
              <TableSkeleton columns={canWrite ? 4 : 3} />
            </Loading>
          ) : spots.isError ? (
            <ErrorMessage error={spots.error} />
          ) : spots.data.length === 0 ? (
            <p className="text-sm">
              <Trans>The edition has no spots yet.</Trans>
            </p>
          ) : (
            <SpotsTable
              editionId={edition.id}
              spots={spots.data}
              base={canWrite ? `${base}/spots` : undefined}
            />
          )}
        </Section>
      </Wait>
    </>
  )
}

function Lead({ text, action }: { text: ReactNode; action: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-2xl text-sm">{text}</p>
      {action}
    </div>
  )
}

/**
 * The venue's name, address, city and note, and its point, which a press on the map beside them
 * sets (V1-V3); the edition's other points stand on the same map.
 */
function VenueForm({
  edition,
  travelOptions,
  spots,
  canWrite,
}: {
  edition: Edition
  travelOptions: TravelOption[]
  spots: Spot[]
  canWrite: boolean
}) {
  const { t } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const [fields, setFields] = useState<VenueFields>(() => venueFields(edition))
  const [problems, setProblems] = useState<VenueProblem[]>([])
  const wrong = (field: VenueProblem) => problems.includes(field)
  const set = (changes: Partial<VenueFields>) => setFields((held) => ({ ...held, ...changes }))
  const save = useMutation({
    ...setVenueOptions(api),
    meta: { success: msg`The venue is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: editionsKey(api) }),
  })
  const edited = useMemo<Edited>(() => ({ shape: 'venue', point: fields.point }), [fields.point])
  const marks = useEditionMarks(edition, travelOptions, spots, edited)
  const [start] = useState(() => fields.point)
  const length = fields.note.length
  const max = MAX_VENUE_NOTE_LENGTH

  const text = (
    label: string,
    field: 'name' | 'address' | 'city',
    error: string,
    hint?: string,
  ) => (
    <FormField label={label} hint={hint} error={wrong(field) && error}>
      {(control) => (
        <Input
          {...control}
          disabled={!canWrite}
          value={fields[field]}
          onChange={(event) => set({ [field]: event.target.value })}
        />
      )}
    </FormField>
  )

  return (
    <form
      noValidate
      className="flex flex-wrap gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        const read = venueBody(fields)
        setProblems('problems' in read ? read.problems : [])
        if ('body' in read) save.mutate({ params: { editionId: edition.id }, body: read.body })
      }}
    >
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
        {text(t`Name of the place`, 'name', t`Enter a name of up to 200 characters.`)}
        {text(t`Address`, 'address', t`Enter an address of up to 300 characters.`)}
        {text(
          t`City`,
          'city',
          t`Enter a city of up to 100 characters.`,
          t`The portal shows the city on the list of editions too.`,
        )}
        <PointField
          point={fields.point}
          onClear={canWrite ? () => set({ point: null }) : undefined}
          hint={
            canWrite
              ? t`Use the button on the map, then press the map where the entrance is, and the coordinates fill in. The point puts the edition on the portal’s maps.`
              : t`The point puts the edition on the portal’s maps.`
          }
        />
        <FormField
          label={t`Note on getting there`}
          hint={t`Optional, such as that the car park fills up on Saturday. It stands under the travel options.`}
          error={wrong('note') && t`Enter a note of up to 300 characters.`}
        >
          {(control) => (
            <>
              <Textarea
                {...control}
                rows={3}
                disabled={!canWrite}
                maxLength={MAX_VENUE_NOTE_LENGTH}
                value={fields.note}
                onChange={(event) => set({ note: event.target.value })}
              />
              <p className="text-muted-foreground text-right text-xs tabular-nums">
                <Trans>
                  {length} of {max} characters
                </Trans>
              </p>
            </>
          )}
        </FormField>
        {canWrite && (
          <div>
            <Button type="submit" disabled={save.isPending}>
              <Trans>Save the venue</Trans>
            </Button>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-[999_1_24rem] flex-col gap-2">
        <PointMap
          marks={marks}
          start={start}
          onPick={canWrite ? (point) => set({ point }) : undefined}
          subject="venue"
          pointed={fields.point !== null}
        />
        <p className="text-muted-foreground text-sm">
          <Trans>
            Outlined marks are travel options, filled ones spots: their points are set on their own
            pages.
          </Trans>
        </p>
      </div>
    </form>
  )
}

/** The moves of an entry in its row: up unless it is first, down unless it is last. */
function Moves({
  place,
  last,
  pending,
  onMove,
}: {
  place: number
  last: boolean
  pending: boolean
  onMove: (position: number) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {place > 1 && (
        <Button variant="outline" disabled={pending} onClick={() => onMove(place - 1)}>
          <Trans>Move up</Trans>
        </Button>
      )}
      {!last && (
        <Button variant="outline" disabled={pending} onClick={() => onMove(place + 1)}>
          <Trans>Move down</Trans>
        </Button>
      )}
    </div>
  )
}

function TravelOptionsTable({
  editionId,
  travelOptions,
  base,
}: {
  editionId: string
  travelOptions: TravelOption[]
  base: string | undefined
}) {
  const { i18n } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const update = useMutation({
    ...updateTravelOptionOptions(api),
    meta: { success: msg`The travel option is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: travelOptionsKey(api) }),
  })

  return (
    <Table>
      <caption className="sr-only">
        <Trans>Travel options of the edition</Trans>
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="w-12">
            <Trans context="a place in a list">No.</Trans>
          </TableHead>
          <TableHead scope="col">
            <Trans>Travel option</Trans>
          </TableHead>
          <TableHead scope="col">
            <Trans>Walk</Trans>
          </TableHead>
          <TableHead scope="col">
            <Trans>On the map</Trans>
          </TableHead>
          {base && (
            <TableHead scope="col">
              <Trans>Actions</Trans>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {travelOptions.map((option, index) => {
          const { label, Icon } = TRAVEL_OPTION_KIND_VIEW[option.kind]
          const to = base && `${base}/${option.id}`
          const minutes = option.walkMinutes
          return (
            <LinkRow key={option.id} to={to}>
              <TableCell className="text-muted-foreground align-top tabular-nums">
                {index + 1}
              </TableCell>
              <TableCell className="max-w-xl align-top whitespace-normal">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon aria-hidden="true" className="text-primary size-4" />
                  <span className="text-muted-foreground text-sm">{i18n._(label)}</span>
                  {to ? (
                    <RowLink to={to} className="font-semibold">
                      {option.name}
                    </RowLink>
                  ) : (
                    <span className="font-semibold">{option.name}</span>
                  )}
                </div>
                {option.lines.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-1">
                    {option.lines.map((line) => (
                      <li key={line}>
                        <Badge variant="secondary">{line}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </TableCell>
              <TableCell className="align-top tabular-nums">
                {minutes === null ? '—' : <Trans>{minutes} min</Trans>}
              </TableCell>
              <TableCell className="align-top">
                {option.point ? <Trans>On the map</Trans> : <Trans>Not on the map</Trans>}
              </TableCell>
              {to && (
                <TableCell className="align-top">
                  <Moves
                    place={index + 1}
                    last={index === travelOptions.length - 1}
                    pending={update.isPending}
                    onMove={(position) =>
                      update.mutate({
                        params: { editionId, travelOptionId: option.id },
                        body: { position },
                      })
                    }
                  />
                </TableCell>
              )}
            </LinkRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function SpotsTable({
  editionId,
  spots,
  base,
}: {
  editionId: string
  spots: Spot[]
  base: string | undefined
}) {
  const { i18n } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const update = useMutation({
    ...updateSpotOptions(api),
    meta: { success: msg`The spot is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: spotsKey(api) }),
  })

  return (
    <Table>
      <caption className="sr-only">
        <Trans>Spots of the edition</Trans>
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="w-12">
            <Trans context="a place in a list">No.</Trans>
          </TableHead>
          <TableHead scope="col">
            <Trans>Spot</Trans>
          </TableHead>
          <TableHead scope="col">
            <Trans>Opening hours</Trans>
          </TableHead>
          {base && (
            <TableHead scope="col">
              <Trans>Actions</Trans>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {spots.map((spot, index) => {
          const { label, Icon } = SPOT_KIND_VIEW[spot.kind]
          const to = base && `${base}/${spot.id}`
          return (
            <LinkRow key={spot.id} to={to}>
              <TableCell className="text-muted-foreground align-top tabular-nums">
                {index + 1}
              </TableCell>
              <TableCell className="max-w-xl align-top whitespace-normal">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon aria-hidden="true" className="text-primary size-4" />
                  <span className="text-muted-foreground text-sm">{i18n._(label)}</span>
                  {to ? (
                    <RowLink to={to} className="font-semibold">
                      {spot.name}
                    </RowLink>
                  ) : (
                    <span className="font-semibold">{spot.name}</span>
                  )}
                </div>
                {spot.description && (
                  <p className="text-muted-foreground mt-1 text-sm">{spot.description}</p>
                )}
              </TableCell>
              <TableCell className="align-top">{spot.openingHours ?? '—'}</TableCell>
              {to && (
                <TableCell className="align-top">
                  <Moves
                    place={index + 1}
                    last={index === spots.length - 1}
                    pending={update.isPending}
                    onMove={(position) =>
                      update.mutate({ params: { editionId, spotId: spot.id }, body: { position } })
                    }
                  />
                </TableCell>
              )}
            </LinkRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
