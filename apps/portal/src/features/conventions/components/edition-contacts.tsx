import { Trans } from '@lingui/react/macro'
import { type Offer, type PublicEdition } from '@opos/contract'
import { cn } from 'cn'
import { env } from '../../../shared/config/env'
import { editionPath } from '../../../shared/config/routes'
import { linkClass, PrefetchLink, Section } from '../../../shared/ui'
import { documentVersionUrl } from '../../shop'
import { prefetchEdition } from '../api/prefetch'
import { useConventionTime } from '../hooks/use-convention-time'

const rowLink = cn(linkClass, 'inline-flex min-h-11 items-center')

/**
 * What more there is to read at the end of an edition's page: the documents of the edition and
 * its guardian's consent form, and the convention's other editions, the newest first. A part with
 * nothing to show is left out.
 */
export function EditionContacts({
  tenantSlug,
  offer,
  editions,
  editionId,
  timeZone,
}: {
  tenantSlug: string
  offer: Offer | undefined
  editions: PublicEdition[]
  editionId: string
  timeZone: string
}) {
  const time = useConventionTime(timeZone)
  const documents = offer?.documents ?? []
  const consentForm = offer?.guardianConsentFormUrl ?? null
  const others = editions
    .filter((edition) => edition.id !== editionId)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))] items-stretch gap-x-6 gap-y-5">
      {(documents.length > 0 || consentForm) && (
        <Section title={<Trans>Documents</Trans>} className="flex-1 gap-0 px-5 py-2 text-body">
          <ul className="flex flex-col">
            {documents.map((document) => (
              <li key={document.versionId}>
                <a
                  href={documentVersionUrl(env.VITE_API_URL, tenantSlug, document.versionId)}
                  className={rowLink}
                  target="_blank"
                  rel="noreferrer"
                >
                  {document.title}
                </a>
              </li>
            ))}
            {consentForm && (
              <li>
                <a href={consentForm} className={rowLink} target="_blank" rel="noreferrer">
                  <Trans>Guardian consent form</Trans>
                </a>
              </li>
            )}
          </ul>
        </Section>
      )}
      {others.length > 0 && (
        <Section title={<Trans>Other editions</Trans>} className="flex-1 gap-0 px-5 py-2 text-body">
          <ul className="flex flex-col">
            {others.map((edition) => (
              <li key={edition.id}>
                <PrefetchLink
                  to={editionPath(tenantSlug, edition.slug)}
                  prefetch={(client) => prefetchEdition(client, tenantSlug, edition.slug)}
                  className="group flex min-h-12 flex-wrap items-center justify-between gap-x-3 py-1"
                >
                  <span className={cn(linkClass, 'font-semibold')}>{edition.name}</span>
                  <span className="text-muted-foreground text-body">
                    {time.dates(edition.startsAt, edition.endsAt)}
                  </span>
                </PrefetchLink>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
