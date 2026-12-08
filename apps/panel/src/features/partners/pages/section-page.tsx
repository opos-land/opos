import { msg } from '@lingui/core/macro'
import { Plural, Trans, useLingui } from '@lingui/react/macro'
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
  partnerSectionsOptions,
  partnersKey,
  removePartnerSectionOptions,
  updatePartnerSectionOptions,
} from '../api/partners'
import { SectionForm } from '../components/section-form'

/**
 * One section of an edition’s partners (`/editions/:editionSlug/partners/sections/:sectionId`),
 * for a member with editionPage=write in the edition: its name and its deletion, which takes its
 * partners and their logos with it (docs/specs/0018-edition-partners.md, S3). Its place among the
 * sections is changed in the list.
 */
export function SectionPage() {
  const { t } = useLingui()
  const { editionSlug, sectionId } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const sections = useQuery({
    ...partnerSectionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  const section = sections.data?.find((entry) => entry.id === sectionId)
  usePageTitle(section?.name ?? t`Partners`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/partners`
  const name = section?.name ?? ''

  const refresh = () => queryClient.invalidateQueries({ queryKey: partnersKey(api) })
  const update = useMutation({
    ...updatePartnerSectionOptions(api),
    meta: { success: msg`The section is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removePartnerSectionOptions(api),
    meta: { success: msg`The section “${name}” is deleted.` },
    onSuccess: async () => {
      await refresh()
      void navigate(list, { replace: true })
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
    <PageSkeleton description>
      {back}
      <Section title={<Trans>Partner section</Trans>}>
        <FormSkeleton fields={1} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />
  if (sections.isPending) return waiting
  if (sections.isError) return <ErrorMessage error={sections.error} />
  if (!section) return <NotFoundView />

  const params = { editionId: edition.id, sectionId: section.id }
  const count = section.partners.length
  return (
    <>
      <PageHeader title={section.name} description={edition.name} />
      {back}
      <Section title={<Trans>Partner section</Trans>}>
        <SectionForm
          key={section.name}
          initial={section.name}
          pending={update.isPending}
          submitLabel={<Trans>Save the section</Trans>}
          onSubmit={(body) => update.mutate({ params, body })}
        />
      </Section>
      <Section title={<Trans>Delete the section</Trans>}>
        <p className="text-sm">
          <Trans>
            Deleting a section cannot be undone, and its partners go with it. To keep a partner,
            move it to another section on its own page first.
          </Trans>
        </p>
        <div>
          <IrreversibleAction
            label={<Trans>Delete the section</Trans>}
            title={<Trans>Delete the section “{name}”?</Trans>}
            action={<Trans>Delete the section</Trans>}
            onConfirm={() => remove.mutateAsync({ params })}
          >
            <Plural
              value={count}
              _0="The edition’s page stops showing it."
              one="The edition’s page stops showing it, and its # partner and its logo go with it."
              other="The edition’s page stops showing it, and its # partners and their logos go with it."
            />
          </IrreversibleAction>
        </div>
      </Section>
    </>
  )
}
