import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
import { createPartnerSectionOptions, partnersKey } from '../api/partners'
import { SectionForm } from '../components/section-form'

/**
 * A new section of an edition’s partners (`/editions/:editionSlug/partners/sections/new`), for a
 * member with editionPage=write in the edition. It takes the last place of the sections, and the
 * member is led back to the list.
 */
export function NewSectionPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`New section`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/partners`
  const create = useMutation({
    ...createPartnerSectionOptions(api),
    meta: { success: msg`The section is added.` },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: partnersKey(api) })
      void navigate(list)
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
    <PageSkeleton title={<Trans>New section</Trans>} description>
      {back}
      <Section title={<Trans>Partner section</Trans>}>
        <FormSkeleton fields={1} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !atLeast(access.edition(edition.id).editionPage, 'write')) {
    return <NoPermissionView />
  }

  const editionId = edition.id
  return (
    <>
      <PageHeader title={<Trans>New section</Trans>} description={edition.name} />
      {back}
      <Section title={<Trans>Partner section</Trans>}>
        <SectionForm
          initial=""
          pending={create.isPending}
          submitLabel={<Trans>Add the section</Trans>}
          onSubmit={(body) => create.mutate({ params: { editionId }, body })}
        />
      </Section>
    </>
  )
}
