import { Trans, useLingui } from '@lingui/react/macro'
import { useParams } from 'react-router'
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
import { LinkPreviewEditor } from '../components/link-preview-editor'

/**
 * The preview of a link to the edition's page (`/editions/:editionSlug/link-preview`): its
 * description and its picture beside the preview as a link shows it
 * (docs/specs/0024-link-previews.md, N1). Reading needs editionPage>=read in the edition, changing
 * editionPage=write.
 */
export function EditionLinkPreviewPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`Link preview`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).editionPage : 'none'

  const waiting = (
    <PageSkeleton title={<Trans>Link preview</Trans>} description>
      <Section title={<Trans>Edition page</Trans>}>
        <FormSkeleton fields={2} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !atLeast(level, 'read')) return <NoPermissionView />

  return (
    <>
      <PageHeader title={<Trans>Link preview</Trans>} description={edition.name} />
      <p className="mb-4 max-w-3xl text-sm">
        <Trans>
          What a link to the edition’s page shows where it is shared, in messaging apps and social
          networks, once the edition is published. The shop’s link shows the same unless the shop
          has its own, set in its settings.
        </Trans>
      </p>
      <Section title={<Trans>Edition page</Trans>}>
        <LinkPreviewEditor page="edition" edition={edition} canWrite={atLeast(level, 'write')} />
      </Section>
    </>
  )
}
