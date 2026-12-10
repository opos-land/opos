import { Trans, useLingui } from '@lingui/react/macro'
import { useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  PortalLinks,
  Section,
  TextSkeleton,
} from '../../../shared/ui'
import { OrdersInReview } from '../../orders'
import { atLeast, useCurrentTenant, useTenantTime } from '../../tenants'
import { EditionStatus } from '../components/edition-status'
import { useEditionBySlug } from '../hooks/use-editions'

/**
 * The edition's dashboard: its dates, whether it is active and shown in the portal, the way to its
 * page there and, for an org with tickets read access, to its shop
 * (docs/adr/0163-preview-a-shop-at-a-moment-its-orgs-choose.md), and how many of its orders wait
 * for an org.
 */
export function EditionDashboardPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access } = useCurrentTenant()
  const time = useTenantTime()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(edition?.name ?? tenant.name)

  if (isPending) {
    return (
      <PageSkeleton description>
        <Section title={<Trans>Status</Trans>}>
          <TextSkeleton />
        </Section>
      </PageSkeleton>
    )
  }
  if (isError) return <ErrorMessage error={error} />
  if (!edition) return <NoPermissionView />
  const page = `/${tenant.slug}/${edition.slug}`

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
          <PortalLinks
            links={[
              { path: page, label: <Trans>View in the portal</Trans> },
              ...(atLeast(access.edition(edition.id).tickets, 'read')
                ? [{ path: `${page}/shop`, label: <Trans>View the shop in the portal</Trans> }]
                : []),
            ]}
          />
        </div>
      </Section>
    </>
  )
}
