import { Trans } from '@lingui/react/macro'
import { type Logo, type Offer, type PublicEdition } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { env } from '../../../shared/config/env'
import { linkClass, Section } from '../../../shared/ui'
import { documentVersionUrl } from '../../shop'
import { useConventionTime } from '../hooks/use-convention-time'
import { ConventionLogo } from './convention-logo'

const rowLink = cn(linkClass, 'inline-flex min-h-11 items-center')

/**
 * Who stands behind an edition and what more there is to read, at the end of its page: the
 * organizer, with the convention's logo and the seller its shop names, or the convention's name
 * where the shop names none; the documents of the edition and its guardian's consent form; and
 * the convention's other editions, the newest first. A part with nothing to show is left out.
 */
export function EditionContacts({
  tenantSlug,
  conventionName,
  logo,
  offer,
  editions,
  editionId,
  timeZone,
}: {
  tenantSlug: string
  conventionName: string
  logo: Logo | null
  offer: Offer | undefined
  editions: PublicEdition[]
  editionId: string
  timeZone: string
}) {
  const time = useConventionTime(timeZone)
  const documents = offer?.documents ?? []
  const consentForm = offer?.guardianConsentFormUrl ?? null
  const seller = offer?.seller ?? null
  const others = editions
    .filter((edition) => edition.id !== editionId)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))] items-stretch gap-x-6 gap-y-5">
      <Section title={<Trans>Organizer</Trans>} className="flex-1 gap-3 px-5 py-4 text-base">
        <ConventionLogo tenantSlug={tenantSlug} logo={logo} variant="large" />
        {seller ? (
          <address className="flex flex-col not-italic">
            <span className="font-extrabold">{seller.name}</span>
            <span>{seller.address}</span>
            <a
              href={`mailto:${seller.contactEmail}`}
              className={cn(rowLink, 'self-start [overflow-wrap:anywhere]')}
            >
              {seller.contactEmail}
            </a>
          </address>
        ) : (
          <p className="font-extrabold">{conventionName}</p>
        )}
      </Section>
      {(documents.length > 0 || consentForm) && (
        <Section title={<Trans>Documents</Trans>} className="flex-1 gap-0 px-5 py-2 text-base">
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
                  <Trans>Guardian’s consent form</Trans>
                </a>
              </li>
            )}
          </ul>
        </Section>
      )}
      {others.length > 0 && (
        <Section title={<Trans>Other editions</Trans>} className="flex-1 gap-0 px-5 py-2 text-base">
          <ul className="flex flex-col">
            {others.map((edition) => (
              <li key={edition.id}>
                <Link
                  to={`/conventions/${tenantSlug}/${edition.slug}`}
                  className="group flex min-h-12 flex-wrap items-center justify-between gap-x-3 py-1"
                >
                  <span className={cn(linkClass, 'font-semibold')}>{edition.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {time.dates(edition.startsAt, edition.endsAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
