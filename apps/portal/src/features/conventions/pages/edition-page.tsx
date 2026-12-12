import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { conventionPath, shopPath } from '../../../shared/config/routes'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  NotFoundView,
  Page,
  pillClass,
  pillClosedClass,
  PlateActionSkeleton,
  plateButtonClass,
  plateLinkClass,
  plateOutlineButtonClass,
  Section,
} from '../../../shared/ui'
import { PictureSource, PreviewNotice, usePreviewEdition, usePreviewParts } from '../../preview'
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
import { EditionContacts } from '../components/edition-contacts'
import { EditionKeyDates } from '../components/edition-key-dates'
import { EditionPageSkeleton, partTabsClass } from '../components/edition-page-skeleton'
import { Placeholder } from '../components/edition-placeholders'
import { EditionPartners } from '../components/edition-partners'
import { EditionBlock } from '../components/edition-block'
import { EditionGettingThere } from '../components/edition-getting-there'
import { EditionQuestions } from '../components/edition-questions'
import { useConventionTime } from '../hooks/use-convention-time'
import { useScrollToPart } from '../hooks/use-scroll-to-part'

/** The spacing and type of a card that is a whole part of the page. */
const PART_CARD = 'gap-5 p-5 text-base lg:p-7'

/** A part of the page that is one card, at its own address for the links under the folder. */
function Part({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-6">
      <Section title={title} className={PART_CARD}>
        {children}
      </Section>
    </div>
  )
}

/**
 * One published edition, past or coming, or for its orgs one not published yet, with a notice
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md). Its folder names it, says in
 * short when and where it takes place, in the convention's time zone, leads to its shop while it
 * is open and an account that bought a ticket there to the ticket's order, and keeps its key dates
 * on a card; pills under it lead to each part of the page. The parts: the edition in short, its
 * tickets while the shop is open, the way to its venue, the organizers' answers to the questions
 * visitors ask while the edition shows one, its documents and the convention's other editions,
 * and its partners. The convention's logo stands beside its name in the folder. What the API
 * holds nothing for yet stands as a placeholder. An edition with no venue set says nothing of a
 * place, and one with no venue, no travel option and no spot has no way there.
 */
export function EditionPage() {
  const { t } = useLingui()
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
  const timeZone = convention.data?.timezone ?? 'UTC'
  const time = useConventionTime(timeZone)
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

  const { id: editionId, name, startsAt, endsAt, venueName, venueAddress, venueCity } = shown
  const venue = [venueName, venueAddress, venueCity].filter((part) => part !== null)
  const place = [venueName, venueCity].filter((part) => part !== null).join(', ')
  const ageBands = offer?.ageBands ?? null
  const teensFrom = ageBands?.teenFromAge
  const teensTo = ageBands && ageBands.adultFromAge - 1
  // An edition that shows no question has no FAQ, and no link to it
  // (docs/specs/0019-edition-faq.md, D2).
  const asked = (unpublished ? preview.questions : questions.data) ?? []
  // An edition with no venue, no travel option and no spot has no way there to show
  // (docs/specs/0021-edition-map.md, D5).
  const way = (unpublished ? preview.gettingThere : gettingThere.data) ?? {
    travelOptions: [],
    spots: [],
  }
  const shownPartners = unpublished ? preview.partners : partners.data
  const hasWay = venue.length > 0 || way.travelOptions.length > 0 || way.spots.length > 0

  const parts = [
    { id: 'about', label: t`About` },
    ...(shopShown ? [{ id: 'tickets', label: t`Tickets` }] : []),
    ...(hasWay ? [{ id: 'getting-there', label: t`Map` }] : []),
    ...(asked.length > 0 ? [{ id: 'questions', label: t`Questions` }] : []),
  ]

  return (
    <Page
      width="wide"
      title={name}
      back={
        <Link
          to={conventionPath(tenantSlug)}
          className={cn(plateLinkClass, 'inline-flex items-center gap-2.5')}
        >
          {convention.data.logo && (
            <span className="bg-card grid shrink-0 place-items-center rounded-md p-1">
              <ConventionLogo tenantSlug={tenantSlug} logo={convention.data.logo} variant="small" />
            </span>
          )}
          {convention.data.name}
        </Link>
      }
      lead={
        <>
          <span>{time.dates(startsAt, endsAt)}</span>
          {place && (
            <>
              {' · '}
              <span>{place}</span>
            </>
          )}
        </>
      }
      actions={
        // The action's place is held while the offer is read, so the page below does not move.
        shownOffer.status === 'pending' ? (
          <PlateActionSkeleton />
        ) : (
          (shopShown || myTicket) && (
            <>
              {shopShown && (
                <Link to={shopPath(tenantSlug, editionSlug)} className={plateButtonClass}>
                  <Trans>Buy a ticket</Trans>
                </Link>
              )}
              {myTicket && (
                <Link to={myTicket} className={plateOutlineButtonClass}>
                  <Trans>My ticket</Trans>
                </Link>
              )}
            </>
          )
        )
      }
      aside={
        <EditionKeyDates
          startsAt={startsAt}
          endsAt={endsAt}
          merchPreorderDeadline={offer?.merchPreorderDeadline ?? null}
          timeZone={timeZone}
        />
      }
      asideOnPhones
      tabs={
        <nav aria-label={t`On this page`}>
          <ul className={partTabsClass}>
            {parts.map((part) => (
              <li key={part.id} className="shrink-0">
                <a href={`#${part.id}`} className={cn(pillClass, pillClosedClass, 'lg:px-5')}>
                  {part.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      }
    >
      <div className="flex flex-col gap-12 lg:gap-16">
        <PreviewNotice unpublished={unpublished} shopClosed={shopClosed} />
        <Part id="about" title={<Trans>About the edition</Trans>}>
          <div className="flex flex-col gap-6 lg:flex-row lg:flex-wrap lg:gap-x-14">
            <Placeholder className="self-start lg:flex-[999_1_28rem]">
              <Trans>The organizers’ description of the edition will stand here.</Trans>
            </Placeholder>
            <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-6 gap-y-3.5 lg:flex-[1_1_18rem]">
              <dt className="text-muted-foreground">
                <Trans>When</Trans>
              </dt>
              <dd className="font-semibold first-letter:uppercase">
                {time.days(startsAt, endsAt)}
              </dd>
              {venue.length > 0 && (
                <>
                  <dt className="text-muted-foreground">
                    <Trans>Where</Trans>
                  </dt>
                  <dd>
                    <address className="flex flex-col font-semibold not-italic">
                      {venue.map((part) => (
                        <span key={part}>{part}</span>
                      ))}
                    </address>
                  </dd>
                </>
              )}
              {ageBands && (
                <>
                  <dt className="text-muted-foreground">
                    <Trans>Age</Trans>
                  </dt>
                  <dd className="font-semibold">
                    <Trans>
                      Teens from {teensFrom} to {teensTo} bring a guardian’s written consent.
                    </Trans>
                  </dd>
                </>
              )}
            </dl>
          </div>
        </Part>

        {shopShown && (
          <EditionTickets tenantSlug={tenantSlug} editionSlug={editionSlug} id="tickets" />
        )}

        {hasWay && (
          <EditionBlock
            id="getting-there"
            title={<Trans>Map</Trans>}
            lead={
              <Trans>
                Where the edition takes place, how to get there and what you find on site.
              </Trans>
            }
          >
            <Section level={3} title={<Trans>Getting there</Trans>} className={PART_CARD}>
              <EditionGettingThere edition={shown} gettingThere={way} />
            </Section>
          </EditionBlock>
        )}

        {asked.length > 0 && (
          <Part id="questions" title={<Trans>Frequently asked questions</Trans>}>
            <EditionQuestions questions={asked} />
          </Part>
        )}

        <EditionContacts
          tenantSlug={tenantSlug}
          offer={offer}
          editions={editions.data ?? []}
          editionId={editionId}
          timeZone={timeZone}
        />

        {shownPartners && (
          // The logos of an unpublished edition are its orgs' alone, read with the session.
          <PictureSource value={unpublished ? { tenantSlug, editionId } : null}>
            <EditionPartners tenantSlug={tenantSlug} sections={shownPartners} />
          </PictureSource>
        )}
      </div>
    </Page>
  )
}
