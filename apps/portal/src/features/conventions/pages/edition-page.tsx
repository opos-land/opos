import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  linkClass,
  LoadingView,
  NotFoundView,
  Page,
  pillClass,
  pillClosedClass,
  plateButtonClass,
  plateLinkClass,
  plateOutlineButtonClass,
  Section,
} from '../../../shared/ui'
import { EditionTickets, useOffer, useShopOpen } from '../../shop'
import {
  conventionOptions,
  editionOptions,
  editionsOptions,
  partnersOptions,
  programItemsOptions,
  questionsOptions,
} from '../api/conventions'
import { ConventionLogo } from '../components/convention-logo'
import { EditionContacts } from '../components/edition-contacts'
import { EditionKeyDates } from '../components/edition-key-dates'
import {
  CallsPlaceholder,
  GuestsPlaceholder,
  Placeholder,
} from '../components/edition-placeholders'
import { EditionPartners } from '../components/edition-partners'
import { EditionProgram } from '../components/edition-program'
import { EditionQuestions } from '../components/edition-questions'
import { VenueMap } from '../components/venue-map'
import { useConventionTime } from '../hooks/use-convention-time'
import { useScrollToPart } from '../hooks/use-scroll-to-part'

/** A part of the page that is one card, at its own address for the links under the folder. */
function Part({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-6">
      <Section title={title} className="gap-5 p-5 text-base lg:p-7">
        {children}
      </Section>
    </div>
  )
}

/**
 * One published edition, past or coming. Its folder names it, says in short when and where it
 * takes place, in the convention's time zone, leads to its shop while it is open and to its
 * programme, and keeps its key dates on a card; pills under it lead to each part of the page.
 * The parts: the edition in short, its guests, its programme, its tickets while the shop is
 * open, the calls to take part, the way to its venue, the organizers' answers to the questions
 * visitors ask while the edition shows one, its documents and the convention's other editions,
 * and its partners. The convention's logo stands beside
 * its name in the folder. What the API holds nothing for yet stands as a placeholder. An edition
 * with no venue set says nothing of a place.
 */
export function EditionPage() {
  const { t } = useLingui()
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const convention = useQuery(conventionOptions(tenantSlug))
  const edition = useQuery(editionOptions(tenantSlug, editionSlug))
  const editions = useQuery(editionsOptions(tenantSlug))
  const items = useQuery(programItemsOptions(tenantSlug, editionSlug))
  const partners = useQuery(partnersOptions(tenantSlug, editionSlug))
  const questions = useQuery(questionsOptions(tenantSlug, editionSlug))
  usePageTitle(edition.data?.name ?? convention.data?.name)
  const timeZone = convention.data?.timezone ?? 'UTC'
  const time = useConventionTime(timeZone)
  const shopOpen = useShopOpen(tenantSlug, editionSlug)
  const offer = useOffer(tenantSlug, editionSlug)
  const base = `/conventions/${tenantSlug}`
  // A link to a part, such as the shop's to the questions, lands on it once it is drawn.
  useScrollToPart()

  if (convention.isError || edition.isError) {
    const failed = convention.error ?? edition.error
    return isNotFound(failed) ? <NotFoundView /> : <ErrorMessage error={failed} />
  }
  if (convention.isPending || edition.isPending) return <LoadingView />

  const {
    id: editionId,
    name,
    startsAt,
    endsAt,
    venueName,
    venueAddress,
    venueCity,
    venueLatitude,
    venueLongitude,
  } = edition.data
  const venue = [venueName, venueAddress, venueCity].filter((part) => part !== null)
  const place = [venueName, venueCity].filter((part) => part !== null).join(', ')
  const point =
    venueLatitude !== null && venueLongitude !== null
      ? { lat: venueLatitude, lng: venueLongitude }
      : null
  const editionPath = `${base}/${editionSlug}`
  const ageBands = offer?.ageBands ?? null
  const teensFrom = ageBands?.teenFromAge
  const teensTo = ageBands && ageBands.adultFromAge - 1
  // An edition that shows no question has no FAQ, and no link to it
  // (docs/specs/0019-edition-faq.md, D2).
  const asked = questions.data ?? []

  const parts = [
    { id: 'about', label: t`About` },
    { id: 'guests', label: t`Guests` },
    { id: 'programme', label: t`Programme` },
    ...(shopOpen ? [{ id: 'tickets', label: t`Tickets` }] : []),
    { id: 'get-involved', label: t`Get involved` },
    ...(venue.length > 0 ? [{ id: 'getting-there', label: t`Getting there` }] : []),
    ...(asked.length > 0 ? [{ id: 'questions', label: t`Questions` }] : []),
  ]

  return (
    <Page
      width="wide"
      title={name}
      back={
        <Link to={base} className={cn(plateLinkClass, 'inline-flex items-center gap-2.5')}>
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
        shopOpen ? (
          <>
            <Link to={`${editionPath}/shop`} className={plateButtonClass}>
              <Trans>Buy a ticket</Trans>
            </Link>
            <Link to={`${editionPath}/program`} className={plateOutlineButtonClass}>
              <Trans>See the programme</Trans>
            </Link>
          </>
        ) : (
          <Link to={`${editionPath}/program`} className={plateButtonClass}>
            <Trans>See the programme</Trans>
          </Link>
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
          <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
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

        <GuestsPlaceholder id="guests" />

        {items.data && (
          <EditionProgram
            id="programme"
            items={items.data}
            timeZone={timeZone}
            editionPath={editionPath}
            tenantSlug={tenantSlug}
            editionSlug={editionSlug}
            editionId={editionId}
            ended={new Date(endsAt) <= new Date()}
          />
        )}
        {items.isError && <ErrorMessage error={items.error} />}

        {shopOpen && (
          <EditionTickets tenantSlug={tenantSlug} editionSlug={editionSlug} id="tickets" />
        )}

        <CallsPlaceholder id="get-involved" />

        {venue.length > 0 && (
          <Part id="getting-there" title={<Trans>Getting there</Trans>}>
            <div className="flex flex-col gap-6 lg:flex-row lg:flex-wrap lg:gap-x-10">
              {point && (
                <div className="min-w-0 overflow-hidden rounded-lg lg:flex-[999_1_30rem]">
                  <VenueMap
                    lat={point.lat}
                    lng={point.lng}
                    name={venueName}
                    address={venueAddress}
                    city={venueCity}
                  />
                </div>
              )}
              <div className="flex min-w-0 flex-col gap-4 lg:flex-[1_1_18rem]">
                <address className="flex flex-col not-italic">
                  {venue.map((part, at) => (
                    <span key={part} className={at === 0 ? 'text-lg font-extrabold' : undefined}>
                      {part}
                    </span>
                  ))}
                </address>
                <Placeholder>
                  <Trans>
                    How to get here by public transport, by car and by bike will stand here.
                  </Trans>
                </Placeholder>
                {point && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lng}#map=17/${point.lat}/${point.lng}`}
                    className={cn(linkClass, 'inline-flex min-h-11 items-center self-start')}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Trans>Open in OpenStreetMap</Trans>
                  </a>
                )}
              </div>
            </div>
          </Part>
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

        {partners.data && <EditionPartners tenantSlug={tenantSlug} sections={partners.data} />}
      </div>
    </Page>
  )
}
