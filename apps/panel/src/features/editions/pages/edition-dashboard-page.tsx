import { Trans, useLingui } from '@lingui/react/macro'
import { useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  PortalLink,
  Section,
  TextSkeleton,
  TilesSkeleton,
} from '../../../shared/ui'
import { OrdersInReview } from '../../orders'
import { useCurrentTenant, useTenantTime } from '../../tenants'
import { EditionStatus } from '../components/edition-status'
import { useEditionBySlug } from '../hooks/use-editions'

/**
 * The edition's dashboard: its dates, whether it is active and shown in the portal, the way to its
 * page there, and how many of its orders wait for an org.
 */
export function EditionDashboardPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant } = useCurrentTenant()
  const time = useTenantTime()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(edition?.name ?? tenant.name)

  if (isPending) {
    return (
      <PageSkeleton description>
        <TilesSkeleton count={1} />
        <Section title={<Trans>Status</Trans>}>
          <TextSkeleton />
        </Section>
      </PageSkeleton>
    )
  }
  if (isError) return <ErrorMessage error={error} />
  if (!edition) return <NoPermissionView />

  return (
    <>
      <PageHeader
        title={edition.name}
        description={time.range(edition.startsAt, edition.endsAt)}
        actions={<EditionStatus edition={edition} />}
      />
      <OrdersInReview
        editionId={edition.id}
        to={`/${tenant.slug}/editions/${edition.slug}/orders`}
      />
      <Section title={<Trans>Status</Trans>}>
        <div className="flex flex-col gap-2 text-sm">
          <p>
            {edition.isActive
              ? t`This is the convention's active edition.`
              : t`This edition is not the convention's active one.`}
          </p>
          <p>
            {edition.isPublished ? (
              <Trans>The edition is published: the portal shows it to everyone.</Trans>
            ) : (
              <Trans>
                The edition is not published: the portal shows it to its organizers alone.
              </Trans>
            )}
          </p>
          <PortalLink path={`/conventions/${tenant.slug}/${edition.slug}`}>
            <Trans>View in the portal</Trans>
          </PortalLink>
        </div>
      </Section>
    </>
  )
}
