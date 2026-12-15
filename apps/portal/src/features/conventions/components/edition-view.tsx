import { Trans, useLingui } from '@lingui/react/macro'
import {
  type Offer,
  type PublicEdition,
  type PublicGettingThere,
  type PublicPartnerSection,
  type PublicQuestion,
  type PublicTenant,
} from '@opos/contract'
import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  Page,
  pillClass,
  pillClosedClass,
  ActionSkeleton,
  callToActionClass,
  secondaryActionClass,
} from '../../../shared/ui'
import { PictureSource, type PictureSourceValue } from '../../preview'
import { EditionContacts } from './edition-contacts'
import { EditionKeyDates } from './edition-key-dates'
import { partTabsClass } from './edition-page-skeleton'
import { EditionPartners } from './edition-partners'
import { EditionBlock } from './edition-block'
import { EditionGettingThere } from './edition-getting-there'
import { EditionQuestions } from './edition-questions'
import { useConventionTime } from '../hooks/use-convention-time'

/**
 * The edition's page for what is known of it already: the page that reads it says what stands
 * around it, the notice, the tickets, the ways on and what is shown of the convention's other
 * editions. The holder of a verification link reads the edition through the same view
 * (docs/specs/0030-shop-verification-link.md, V1).
 */
export function EditionView({
  tenantSlug,
  convention,
  edition: shown,
  offer,
  shopShown,
  shopTo,
  offerPending,
  myTicket,
  tickets,
  notice,
  asked,
  way,
  partners,
  pictureSource,
  editions,
  back,
  partsAs = 'anchors',
}: {
  tenantSlug: string
  convention: PublicTenant
  edition: PublicEdition
  offer: Offer | undefined
  /** Whether the page leads to the shop and shows its tickets. */
  shopShown: boolean
  /** The address of the shop. */
  shopTo: string
  /** Whether the offer is still being read, which holds the place of the page's action. */
  offerPending: boolean
  /** The page of the signed-in account's ticket in the edition, when it bought one there. */
  myTicket?: string
  /** The edition's tickets, drawn while the shop is shown. */
  tickets: ReactNode
  notice: ReactNode
  asked: PublicQuestion[]
  way: PublicGettingThere
  partners: PublicPartnerSection[] | undefined
  /** Where the partners' logos are read, when not from their public addresses. */
  pictureSource: PictureSourceValue | null
  /** The convention's other editions, which the page lists; none under a verification link. */
  editions: PublicEdition[]
  /** What stands above the title: the convention, which a link leads to. */
  back: ReactNode
  /**
   * How the pills under the hero reach a part of the page: an anchor writes it after the `#` of
   * the address, which under a verification link holds the token, so there a button scrolls.
   */
  partsAs?: 'anchors' | 'buttons'
}) {
  const { t } = useLingui()
  const timeZone = convention.timezone
  const time = useConventionTime(timeZone)

  const { id: editionId, name, startsAt, endsAt, venueName, venueAddress, venueCity } = shown
  const venue = [venueName, venueAddress, venueCity].filter((part) => part !== null)
  const place = [venueName, venueCity].filter((part) => part !== null).join(', ')
  const ageBands = offer?.ageBands ?? null
  const teensFrom = ageBands?.teenFromAge
  const teensTo = ageBands && ageBands.adultFromAge - 1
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
      back={back}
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
        offerPending ? (
          <ActionSkeleton />
        ) : (
          (shopShown || myTicket) && (
            <>
              {shopShown && (
                <Link to={shopTo} className={callToActionClass}>
                  <Trans>Buy a ticket</Trans>
                </Link>
              )}
              {myTicket && (
                <Link to={myTicket} className={secondaryActionClass}>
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
                {partsAs === 'buttons' ? (
                  <button
                    type="button"
                    onClick={() => document.getElementById(part.id)?.scrollIntoView()}
                    className={cn(pillClass, pillClosedClass)}
                  >
                    {part.label}
                  </button>
                ) : (
                  <a href={`#${part.id}`} className={cn(pillClass, pillClosedClass)}>
                    {part.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </nav>
      }
    >
      <div className="flex flex-col gap-12 lg:gap-16">
        {notice}
        <EditionBlock id="about" title={<Trans>About the edition</Trans>}>
          <dl className="grid max-w-xl min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-6 gap-y-3.5">
            <dt className="text-muted-foreground">
              <Trans>When</Trans>
            </dt>
            <dd className="font-semibold first-letter:uppercase">{time.days(startsAt, endsAt)}</dd>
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
        </EditionBlock>

        {shopShown && tickets}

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
            <div className="flex flex-col gap-4">
              <h3 className="text-heading">
                <Trans>Getting there</Trans>
              </h3>
              <EditionGettingThere edition={shown} gettingThere={way} />
            </div>
          </EditionBlock>
        )}

        {asked.length > 0 && (
          <EditionBlock id="questions" title={<Trans>Frequently asked questions</Trans>}>
            <EditionQuestions questions={asked} />
          </EditionBlock>
        )}

        <EditionContacts
          tenantSlug={tenantSlug}
          offer={offer}
          editions={editions}
          editionId={editionId}
          timeZone={timeZone}
        />

        {partners && (
          <PictureSource value={pictureSource}>
            <EditionPartners tenantSlug={tenantSlug} sections={partners} />
          </PictureSource>
        )}
      </div>
    </Page>
  )
}
