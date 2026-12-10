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
  partnerSectionsOptions,
  partnersKey,
  removePartnerOptions,
  updatePartnerOptions,
} from '../api/partners'
import { PartnerForm } from '../components/partner-form'
import { PartnerLogo } from '../components/partner-logo'
import { partnerFields } from '../model/partner-form'

/**
 * One partner of an edition (`/editions/:editionSlug/partners/:partnerId`), for a member with
 * editionPage=write in the edition: its fields, its section among them, its logo and its deletion.
 * Its place among the partners of its size, and whether the edition’s page shows it, are changed
 * in the list.
 */
export function PartnerPage() {
  const { t } = useLingui()
  const { editionSlug, partnerId } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const sections = useQuery({
    ...partnerSectionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  const partner = sections.data
    ?.flatMap((section) => section.partners)
    .find((entry) => entry.id === partnerId)
  usePageTitle(partner?.name ?? t`Partners`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/partners`
  const name = partner?.name ?? ''

  const refresh = () => queryClient.invalidateQueries({ queryKey: partnersKey(api) })
  const update = useMutation({
    ...updatePartnerOptions(api),
    meta: { success: msg`The partner is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removePartnerOptions(api),
    meta: { success: msg`The partner “${name}” is deleted.` },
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
  if (!partner) return <NotFoundView />

  const params = { editionId: edition.id, partnerId: partner.id }
  return (
    <>
      <PageHeader title={partner.name} description={edition.name} />
      {back}
      <Section title={<Trans>Partner data</Trans>}>
        <PartnerForm
          // The saved partner fills the form anew; its logo, saved beside the form, does not.
          key={JSON.stringify(partnerFields(partner))}
          initial={partnerFields(partner)}
          sections={sections.data}
          pending={update.isPending}
          submitLabel={<Trans>Save the partner</Trans>}
          onSubmit={(body) => update.mutate({ params, body })}
        />
      </Section>
      <Section title={<Trans>Logo</Trans>}>
        <PartnerLogo editionId={edition.id} partner={partner} />
      </Section>
      <Section title={<Trans>Delete the partner</Trans>}>
        <p className="text-sm">
          <Trans>
            Deleting a partner cannot be undone. To take it off the edition’s page for a while, hide
            it in the list of partners instead.
          </Trans>
        </p>
        <div>
          <IrreversibleAction
            label={<Trans>Delete the partner</Trans>}
            title={<Trans>Delete the partner “{name}”?</Trans>}
            action={<Trans>Delete the partner</Trans>}
            onConfirm={() => remove.mutateAsync({ params })}
          >
            <Trans>The edition’s page stops showing it, and its logo is deleted with it.</Trans>
          </IrreversibleAction>
        </div>
      </Section>
    </>
  )
}
