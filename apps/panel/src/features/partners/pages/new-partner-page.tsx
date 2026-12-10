import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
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
import { createPartnerOptions, partnerSectionsOptions, partnersKey } from '../api/partners'
import { PartnerForm } from '../components/partner-form'
import { emptyPartner } from '../model/partner-form'

/**
 * A new partner of an edition (`/editions/:editionSlug/partners/new`), for a member with
 * editionPage=write in the edition, in the section `?section=` names or else the first one. It
 * takes the last place of its section, and the member is led to its own page, where its logo is
 * set.
 */
export function NewPartnerPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const [search] = useSearchParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const sections = useQuery({
    ...partnerSectionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  usePageTitle(t`New partner`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/partners`
  const create = useMutation({
    ...createPartnerOptions(api),
    meta: { success: msg`The partner is added.` },
    onSuccess: async (partner) => {
      await queryClient.invalidateQueries({ queryKey: partnersKey(api) })
      void navigate(`${list}/${partner.id}`)
    },
  })

  // The way back needs no data: the wait draws it as the page does.
  const back = (
    <p className="text-sm">
      <Link to={list} className="text-primary underline">
        <Trans>All partners</Trans>
      </Link>
    </p>
  )
  const waiting = (
    <PageSkeleton title={<Trans>New partner</Trans>} description>
      {back}
      <Section title={<Trans>Partner data</Trans>}>
        <FormSkeleton fields={5} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />
  if (sections.isPending) return waiting
  if (sections.isError) return <ErrorMessage error={sections.error} />

  const editionId = edition.id
  const asked = search.get('section')
  const section =
    sections.data.find((entry) => entry.id === asked)?.id ?? sections.data[0]?.id ?? ''
  return (
    <>
      <PageHeader title={<Trans>New partner</Trans>} description={edition.name} />
      {back}
      <Section title={<Trans>Partner data</Trans>}>
        {sections.data.length === 0 ? (
          <p className="text-sm">
            <Trans>The edition has no partner sections yet. Add a section first.</Trans>
          </p>
        ) : (
          <PartnerForm
            initial={emptyPartner(section)}
            sections={sections.data}
            pending={create.isPending}
            submitLabel={<Trans>Add the partner</Trans>}
            onSubmit={(body) => create.mutate({ params: { editionId }, body })}
          />
        )}
      </Section>
    </>
  )
}
