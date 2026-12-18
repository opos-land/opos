import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Link, useParams } from 'react-router'
import { conventionPath, shopPath } from '../../../shared/config/routes'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import { ErrorMessage, NotFoundView, linkClass } from '../../../shared/ui'
import { PreviewNotice, usePreviewEdition, usePreviewParts } from '../../preview'
import { EditionTickets, useMyTicketPath, useShownOffer } from '../../shop'
import {
  conventionOptions,
  editionOptions,
  editionsOptions,
  partnersOptions,
  questionsOptions,
  gettingThereOptions,
} from '../api/conventions'
import { ConventionLogo } from '../components/convention-logo'
import { EditionPageSkeleton } from '../components/edition-page-skeleton'
import { EditionView } from '../components/edition-view'
import { useScrollToPart } from '../hooks/use-scroll-to-part'

/**
 * One published edition, past or coming, or for its orgs one not published yet, with a notice
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md). Its hero names it, says in
 * short when and where it takes place, in the convention's time zone, leads to its shop while it
 * is open and an account that bought a ticket there to the ticket's order, and keeps its key dates
 * on a card; pills under it lead to each part of the page. The parts: the edition in short, its
 * tickets while the shop is open, the way to its venue, the organizers' answers to the questions
 * visitors ask while the edition shows one, its documents and the convention's other editions,
 * and its partners. The convention's logo stands beside its name in the hero. A part the API holds
 * nothing for is left out. An edition with no venue set says nothing of a place, and one with no
 * venue, no travel option and no spot has no way there.
 */
export function EditionPage() {
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const convention = useQuery(conventionOptions(tenantSlug))
  const edition = useQuery(editionOptions(tenantSlug, editionSlug))
  const editions = useQuery(editionsOptions(tenantSlug))
  const partners = useQuery(partnersOptions(tenantSlug, editionSlug))
  const questions = useQuery(questionsOptions(tenantSlug, editionSlug))
  const gettingThere = useQuery(gettingThereOptions(tenantSlug, editionSlug))
  // An edition anyone reads as not there may be one its orgs see before it is published.
  const seen = usePreviewEdition(tenantSlug, editionSlug)
  const unpublished = edition.isError && isNotFound(edition.error) && seen.edition !== undefined
  const preview = usePreviewParts(tenantSlug, seen.edition, unpublished)
  const shown = edition.data ?? (unpublished ? seen.edition : undefined)
  usePageTitle(shown?.name ?? convention.data?.name)
  const shownOffer = useShownOffer(tenantSlug, editionSlug)
  const offer = shownOffer.status === 'ready' ? shownOffer.offer : undefined
  // The shop leads on while it is open, and for its orgs while they see it before it opens.
  const shopShown = shownOffer.status === 'ready' && (shownOffer.offer.open || shownOffer.preview)
  const shopClosed = shownOffer.status === 'ready' && shownOffer.preview && !shownOffer.offer.open
  // An account that bought a ticket here goes straight to it, whether the shop is open or not
  // (docs/specs/0025-account-orders-across-conventions.md, A13).
  const myTicket = useMyTicketPath(tenantSlug, shown?.id)
  // A link to a part, such as the shop's to the questions, lands on it once it is drawn.
  useScrollToPart()

  if (convention.isError) {
    return isNotFound(convention.error) ? (
      <NotFoundView />
    ) : (
      <ErrorMessage error={convention.error} />
    )
  }
  if (edition.isError && !isNotFound(edition.error)) return <ErrorMessage error={edition.error} />
  if (convention.isPending || edition.isPending || (edition.isError && !seen.settled)) {
    return <EditionPageSkeleton />
  }
  if (!shown) return <NotFoundView />

  const asked = (unpublished ? preview.questions : questions.data) ?? []
  // An edition with no venue, no travel option and no spot has no way there to show
  // (docs/specs/0021-edition-map.md, D5).
  const way = (unpublished ? preview.gettingThere : gettingThere.data) ?? {
    travelOptions: [],
    spots: [],
  }

  return (
    <EditionView
      tenantSlug={tenantSlug}
      convention={convention.data}
      edition={shown}
      offer={offer}
      shopShown={shopShown}
      shopTo={shopPath(tenantSlug, editionSlug)}
      offerPending={shownOffer.status === 'pending'}
      myTicket={myTicket}
      tickets={<EditionTickets tenantSlug={tenantSlug} editionSlug={editionSlug} id="tickets" />}
      notice={<PreviewNotice unpublished={unpublished} shopClosed={shopClosed} />}
      // An edition that shows no question has no FAQ, and no link to it
      // (docs/specs/0019-edition-faq.md, D2).
      asked={asked}
      way={way}
      partners={unpublished ? preview.partners : partners.data}
      // The logos of an unpublished edition are its orgs' alone, read with the session.
      pictureSource={unpublished ? { tenantSlug, editionId: shown.id } : null}
      editions={editions.data ?? []}
      back={
        <Link
          to={conventionPath(tenantSlug)}
          className={cn(linkClass, 'inline-flex items-center gap-2.5')}
        >
          {convention.data.logo && (
            <span className="grid shrink-0 place-items-center">
              <ConventionLogo tenantSlug={tenantSlug} logo={convention.data.logo} variant="small" />
            </span>
          )}
          {convention.data.name}
        </Link>
      }
    />
  )
}
