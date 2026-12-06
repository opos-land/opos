import { Trans } from '@lingui/react/macro'
import { Navigate } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { ErrorMessage, PageHeader, PageSkeleton, TextSkeleton } from '../../../shared/ui'
import { useCurrentTenant } from '../../tenants'
import { useEditions } from '../hooks/use-editions'
import { defaultEdition } from '../model/default-edition'

/**
 * Entering a convention opens the member's edition. With no edition to open, the
 * convention settings open on what the member holds of them, or the member learns there is nothing
 * for them yet.
 */
export function ConventionEntryPage() {
  const { tenant, access } = useCurrentTenant()
  usePageTitle(tenant.name)
  const editions = useEditions()

  if (editions.isPending) {
    return (
      <PageSkeleton title={tenant.name}>
        <TextSkeleton />
      </PageSkeleton>
    )
  }
  if (editions.isError) return <ErrorMessage error={editions.error} />

  const edition = defaultEdition(editions.data ?? [])
  if (edition) return <Navigate to={`/${tenant.slug}/editions/${edition.slug}`} replace />
  if (access.settingsEntry !== null) {
    // The editions for who reads the settings, the branding for who holds that alone.
    return (
      <Navigate to={`/${tenant.slug}/settings${access.settingsEntry || '/editions'}`} replace />
    )
  }

  return (
    <>
      <PageHeader title={tenant.name} />
      <p className="max-w-xl text-sm">
        <Trans>
          You have no access to any edition of this convention yet. A head organizer can give it to
          you.
        </Trans>
      </p>
    </>
  )
}
