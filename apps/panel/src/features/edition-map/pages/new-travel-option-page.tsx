import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  FormSkeleton,
  PageSkeleton,
  NoPermissionView,
  PageHeader,
  Section,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  createTravelOptionOptions,
  spotsOptions,
  travelOptionsKey,
  travelOptionsOptions,
} from '../api/edition-map'
import { TravelOptionForm } from '../components/travel-option-form'
import { travelOptionFields } from '../model/map-forms'

/**
 * A new travel option of an edition (`/editions/:editionSlug/map/travel-options/new`), for a
 * member with editionPage=write in the edition. It takes the last place of the travel options,
 * and the member is led to its own page (docs/specs/0021-edition-map.md, T4, N3).
 */
export function NewTravelOptionPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`New travel option`, edition?.name ?? tenant.name)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const travelOptions = useQuery({
    ...travelOptionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  const spots = useQuery({ ...spotsOptions(api, edition?.id ?? ''), enabled: canWrite })
  const map = `/${tenant.slug}/editions/${editionSlug ?? ''}/map`
  const create = useMutation({
    ...createTravelOptionOptions(api),
    meta: { success: msg`The travel option is added.` },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: travelOptionsKey(api) })
      void navigate(`${map}/travel-options/${created.id}`, { replace: true })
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
    <PageSkeleton title={<Trans>New travel option</Trans>} description>
      {back}
      <Section title={<Trans>Travel option</Trans>}>
        <FormSkeleton fields={4} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />

  const editionId = edition.id
  return (
    <>
      <PageHeader title={<Trans>New travel option</Trans>} description={edition.name} />
      {back}
      <Section title={<Trans>Travel option</Trans>}>
        <TravelOptionForm
          id={null}
          initial={travelOptionFields()}
          edition={edition}
          travelOptions={travelOptions.data ?? []}
          spots={spots.data ?? []}
          pending={create.isPending}
          submitLabel={<Trans>Add the travel option</Trans>}
          onSubmit={(body) => create.mutate({ params: { editionId }, body })}
        />
      </Section>
    </>
  )
}
