import { useLingui } from '@lingui/react/macro'
import { useLocation } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { ErrorMessage } from '../../../shared/ui'
import {
  ConventionLogo,
  EditionPageSkeleton,
  EditionView,
  useScrollToPart,
} from '../../conventions'
import { EditionTicketsView } from '../../shop'
import { LinkNotWorking } from '../components/link-not-working'
import { VerificationNotice } from '../components/verification-notice'
import { useVerification } from '../hooks/use-verification'
import { pictureSourceOf, verifyCheckoutPath, verifyShopPath } from '../model/links'

/**
 * The edition's page under a shop's verification link (docs/specs/0031-shop-verification-link.md,
 * V1-V9): the page buyers read, fed by what the link opens, with the notice and with no way out of
 * the link: no convention page, no other edition, no ticket of an account. Its tab names nothing
 * of the edition.
 */
export function VerifyEditionPage() {
  const { t } = useLingui()
  usePageTitle(t`Shop verification`)
  const link = useVerification()
  // A link to a part of the page, such as the shop's to the questions, names it in the state: the
  // `#` of the address holds the token.
  const part = (useLocation().state as { part?: string } | null)?.part ?? null
  useScrollToPart(part)

  if (link.status === 'broken') return <LinkNotWorking />
  if (link.status === 'error') return <ErrorMessage error={link.error} />
  if (link.status === 'pending') return <EditionPageSkeleton />
  const { token, data } = link
  const { convention, edition, parts, offer } = data

  return (
    <EditionView
      tenantSlug={convention.slug}
      convention={convention}
      edition={edition}
      offer={offer}
      shopShown
      shopTo={verifyShopPath(token)}
      offerPending={false}
      tickets={
        <EditionTicketsView
          offer={offer}
          checkout={(ticketType) => verifyCheckoutPath(token, ticketType)}
          id="tickets"
        />
      }
      notice={<VerificationNotice />}
      asked={parts.questions}
      way={parts.gettingThere}
      partners={parts.partners}
      pictureSource={pictureSourceOf(token)}
      editions={[]}
      back={
        <span className="inline-flex items-center gap-2.5">
          {convention.logo && (
            <span className="grid shrink-0 place-items-center">
              <ConventionLogo tenantSlug={convention.slug} logo={convention.logo} variant="small" />
            </span>
          )}
          {convention.name}
        </span>
      }
      partsAs="buttons"
    />
  )
}
