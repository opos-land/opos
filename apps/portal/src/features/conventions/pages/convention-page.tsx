import { Trans } from '@lingui/react/macro'
import { type PublicEdition } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  ErrorMessage,
  linkClass,
  Loading,
  NotFoundView,
  Page,
  PageSkeleton,
  PrefetchLink,
  Section,
  TextSkeleton,
} from '../../../shared/ui'
import { prefetchEdition } from '../api/prefetch'
import { usePreviewEditions } from '../../preview'
import { MyOrders } from '../../shop'
import { activeEditionOptions, conventionOptions, editionsOptions } from '../api/conventions'
import { ConventionLogo } from '../components/convention-logo'
import { EditionSummary } from '../components/edition-summary'
import { useConventionTime } from '../hooks/use-convention-time'
import { otherEditions } from '../model/edition-order'

/** Marks an edition only the convention's organizers see yet. */
function NotPublished() {
  return (
    <Badge variant="outline">
      <Trans>Not published</Trans>
    </Badge>
  )
}

/**
 * A convention's page: its name and logo, for a signed-in account its orders in the convention,
 * its active edition as that edition's own page shows it, and its other published editions, the
 * coming ones first. Its organizers also see the editions they are preparing, marked as not
 * published (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P3).
 */
export function ConventionPage() {
  const { tenantSlug = '' } = useParams()
  const convention = useQuery(conventionOptions(tenantSlug))
  usePageTitle(convention.data?.name)
  const active = useQuery(activeEditionOptions(tenantSlug))
  const editions = useQuery(editionsOptions(tenantSlug))
  const seen = usePreviewEditions(tenantSlug)
  const hidden = seen.editions.filter((edition) => !edition.isPublished)
  const hiddenIds = new Set(hidden.map((edition) => edition.id))
  // No published edition is active: an org may see the one that is, not published yet.
  const activeHidden =
    active.isError && isNotFound(active.error)
      ? hidden.find((edition) => edition.isActive)
      : undefined
  const time = useConventionTime(convention.data?.timezone ?? 'UTC')
  const base = `/conventions/${tenantSlug}`

  if (convention.isPending) {
    return (
      <PageSkeleton back={false}>
        <TextSkeleton />
      </PageSkeleton>
    )
  }
  if (convention.isError) {
    return isNotFound(convention.error) ? (
      <NotFoundView />
    ) : (
      <ErrorMessage error={convention.error} />
    )
  }

  const { name, timezone, logo } = convention.data
  // An edition seen as the API holds it for its orgs carries more than a visitor's list names.
  const listed: PublicEdition[] = [...(editions.data ?? []), ...hidden]
  const others = otherEditions(listed)
  const activeOne = active.data ?? activeHidden
  return (
    <Page
      title={
        <span className="flex items-center gap-3">
          <ConventionLogo tenantSlug={tenantSlug} logo={logo} variant="large" />
          {name}
        </span>
      }
    >
      <MyOrders tenantSlug={tenantSlug} timeZone={timezone} />
      {active.isPending || (active.isError && isNotFound(active.error) && !seen.settled) ? (
        <Loading>
          <TextSkeleton lines={4} />
        </Loading>
      ) : activeOne ? (
        <Section
          title={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <PrefetchLink
                to={`${base}/${activeOne.slug}`}
                prefetch={(client) => prefetchEdition(client, tenantSlug, activeOne.slug)}
                className={linkClass}
              >
                {activeOne.name}
              </PrefetchLink>
              {activeOne === activeHidden && (
                <>
                  {' '}
                  <NotPublished />
                </>
              )}
            </span>
          }
        >
          <EditionSummary
            edition={activeOne}
            tenantSlug={tenantSlug}
            timeZone={timezone}
            editionPath={`${base}/${activeOne.slug}`}
          />
        </Section>
      ) : isNotFound(active.error) ? (
        <p>
          <Trans>No edition of this convention is active.</Trans>
        </p>
      ) : (
        <ErrorMessage error={active.error} />
      )}
      {editions.isError && !isNotFound(editions.error) && <ErrorMessage error={editions.error} />}
      {others.length > 0 && (
        <Section title={<Trans>Other editions</Trans>}>
          <ul className="flex flex-col gap-3">
            {others.map((edition) => (
              <li key={edition.id} className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <PrefetchLink
                    to={`${base}/${edition.slug}`}
                    prefetch={(client) => prefetchEdition(client, tenantSlug, edition.slug)}
                    className={linkClass}
                  >
                    {edition.name}
                  </PrefetchLink>
                  {hiddenIds.has(edition.id) && (
                    <>
                      {' '}
                      <NotPublished />
                    </>
                  )}
                </span>
                <span className="text-muted-foreground text-sm">
                  {time.dates(edition.startsAt, edition.endsAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  )
}
