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
  removeTravelOptionOptions,
  spotsOptions,
  travelOptionsKey,
  travelOptionsOptions,
  updateTravelOptionOptions,
} from '../api/edition-map'
import { TravelOptionForm } from '../components/travel-option-form'
import { travelOptionFields } from '../model/map-forms'

/**
 * One travel option of an edition (`/editions/:editionSlug/map/travel-options/:travelOptionId`),
 * for a member with editionPage=write in the edition: its fields and point, and its deletion
 * (docs/specs/0021-edition-map.md, T4, N3). Its place among the travel options is changed on the
 * map page.
 */
export function TravelOptionPage() {
  const { t } = useLingui()
  const { editionSlug, travelOptionId } = useParams()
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
  const option = travelOptions.data?.find((entry) => entry.id === travelOptionId)
  usePageTitle(option?.name ?? t`Map`, edition?.name ?? tenant.name)
  const map = `/${tenant.slug}/editions/${editionSlug ?? ''}/map`
  const name = option?.name ?? ''

  const refresh = () => queryClient.invalidateQueries({ queryKey: travelOptionsKey(api) })
  const update = useMutation({
    ...updateTravelOptionOptions(api),
    meta: { success: msg`The travel option is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removeTravelOptionOptions(api),
    meta: { success: msg`The travel option “${name}” is deleted.` },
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
      <Section title={<Trans>Travel option</Trans>}>
        <FormSkeleton fields={4} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />
  if (travelOptions.isPending) return waiting
  if (travelOptions.isError) return <ErrorMessage error={travelOptions.error} />
  if (!option) return <NotFoundView />

  const params = { editionId: edition.id, travelOptionId: option.id }
  return (
    <>
      <PageHeader title={option.name} description={edition.name} />
      {back}
      <Section title={<Trans>Travel option</Trans>}>
        <TravelOptionForm
          key={JSON.stringify(option)}
          id={option.id}
          initial={travelOptionFields(option)}
          edition={edition}
          travelOptions={travelOptions.data}
          spots={spots.data ?? []}
          pending={update.isPending}
          submitLabel={<Trans>Save the travel option</Trans>}
          onSubmit={(body) => update.mutate({ params, body })}
        />
      </Section>
      <Section title={<Trans>Delete the travel option</Trans>}>
        <p className="text-sm">
          <Trans>Deleting a travel option cannot be undone.</Trans>
        </p>
        <div>
          <IrreversibleAction
            label={<Trans>Delete the travel option</Trans>}
            title={<Trans>Delete the travel option “{name}”?</Trans>}
            action={<Trans>Delete the travel option</Trans>}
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
