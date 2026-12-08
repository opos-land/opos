import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  IrreversibleAction,
  FormSkeleton,
  PageSkeleton,
  NoPermissionView,
  NotFoundView,
  PageHeader,
  Section,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  removeSpotOptions,
  spotsKey,
  spotsOptions,
  travelOptionsOptions,
  updateSpotOptions,
} from '../api/edition-map'
import { SpotForm } from '../components/spot-form'
import { spotFields } from '../model/map-forms'

/**
 * One spot of an edition (`/editions/:editionSlug/map/spots/:spotId`), for a member with
 * editionPage=write in the edition: its fields and point, and its deletion
 * (docs/specs/0021-edition-map.md, S3, N3). Its place among the spots is changed on the map page.
 */
export function SpotPage() {
  const { t } = useLingui()
  const { editionSlug, spotId } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const travelOptions = useQuery({
    ...travelOptionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  const spots = useQuery({ ...spotsOptions(api, edition?.id ?? ''), enabled: canWrite })
  const spot = spots.data?.find((entry) => entry.id === spotId)
  usePageTitle(spot?.name ?? t`Map`, edition?.name ?? tenant.name)
  const map = `/${tenant.slug}/editions/${editionSlug ?? ''}/map`
  const name = spot?.name ?? ''

  const refresh = () => queryClient.invalidateQueries({ queryKey: spotsKey(api) })
  const update = useMutation({
    ...updateSpotOptions(api),
    meta: { success: msg`The spot is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removeSpotOptions(api),
    meta: { success: msg`The spot “${name}” is deleted.` },
    onSuccess: async () => {
      await refresh()
      void navigate(map, { replace: true })
    },
  })

  // The way back needs no data: the wait draws it as the page does.
  const back = (
    <p className="text-sm">
      <Link to={map} className="text-primary underline">
        <Trans>The whole map</Trans>
      </Link>
    </p>
  )
  const waiting = (
    <PageSkeleton description>
      {back}
      <Section title={<Trans>Spot</Trans>}>
        <FormSkeleton fields={3} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />
  if (spots.isPending) return waiting
  if (spots.isError) return <ErrorMessage error={spots.error} />
  if (!spot) return <NotFoundView />

  const params = { editionId: edition.id, spotId: spot.id }
  return (
    <>
      <PageHeader title={spot.name} description={edition.name} />
      {back}
      <Section title={<Trans>Spot</Trans>}>
        <SpotForm
          key={JSON.stringify(spot)}
          id={spot.id}
          initial={spotFields(spot)}
          edition={edition}
          travelOptions={travelOptions.data ?? []}
          spots={spots.data}
          pending={update.isPending}
          submitLabel={<Trans>Save the spot</Trans>}
          onSubmit={(body) => update.mutate({ params, body })}
        />
      </Section>
      <Section title={<Trans>Delete the spot</Trans>}>
        <p className="text-sm">
          <Trans>Deleting a spot cannot be undone.</Trans>
        </p>
        <div>
          <IrreversibleAction
            label={<Trans>Delete the spot</Trans>}
            title={<Trans>Delete the spot “{name}”?</Trans>}
            action={<Trans>Delete the spot</Trans>}
            onConfirm={() => remove.mutateAsync({ params })}
          >
            <Trans>
              The edition’s page stops showing it and its point on the map. This cannot be undone.
            </Trans>
          </IrreversibleAction>
        </div>
      </Section>
    </>
  )
}
