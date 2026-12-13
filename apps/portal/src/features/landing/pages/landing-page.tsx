import { Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod } from '@opos/contract'
import { cn } from 'cn'
import { useId } from 'react'
import { Link, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import {
  ActionSkeleton,
  Blocks,
  callToActionClass,
  heroActionsClass,
  heroAsideClass,
  heroClass,
  heroColumnClass,
  heroLeadClass,
  pageHeadingClass,
  secondaryActionClass,
  Skeleton,
  SKELETON_CLASSES,
} from '../../../shared/ui'
import { EditionDirectory, EditionsOnMap } from '../../conventions'
import { HERO_ARTWORK, HeroArtwork } from '../components/hero-artwork'
import { PeriodTimeline } from '../components/period-timeline'
import { ArrowRightIcon, PersonIcon, TicketIcon } from '../../../shared/ui'

/** The card of an account's points, and of its blocks while the session is read. */
const benefitsFrameClass = cn(heroAsideClass, 'bg-background shadow-raised rounded-lg border p-4')
/** A point of the card: one line parts it from the next, with none above or below. */
const benefitClass = 'flex flex-col gap-1 py-3 first:pt-0 last:pb-0'

/**
 * What an account gives an attendee, in two points on a card beside the headline: a visitor reads
 * them before signing up. One line parts the points, with none above or below them.
 */
function AccountBenefits() {
  const headingId = useId()
  return (
    <aside aria-labelledby={headingId} className={benefitsFrameClass}>
      <h2 id={headingId} className="sr-only">
        <Trans>One account for every convention</Trans>
      </h2>
      <dl className="flex flex-col divide-y">
        <div className={benefitClass}>
          <dt className="text-subheading flex items-center gap-2">
            <TicketIcon aria-hidden className="size-4 shrink-0" />
            <Trans>Tickets at hand</Trans>
          </dt>
          <dd className="text-caption">
            <Trans>
              Your orders from every convention wait in your account, with their QR codes, and in
              the confirmation email.
            </Trans>
          </dd>
        </div>
        <div className={benefitClass}>
          <dt className="text-subheading flex items-center gap-2">
            <PersonIcon aria-hidden className="size-4 shrink-0" />
            <Trans>A profile of your own</Trans>
          </dt>
          <dd className="text-caption">
            <Trans>
              Publish a public name, an avatar and what you are into, when you want other fans to
              find you.
            </Trans>
          </dd>
        </div>
      </dl>
    </aside>
  )
}

/**
 * The visitor's lead while the session is read: the lines the real lead wraps to, three on a phone
 * and two on a wider screen, as spans, since a lead is a line of text.
 */
function LeadBlocks() {
  const line = cn(SKELETON_CLASSES, 'block h-4')
  return (
    <Blocks inline className="flex flex-col gap-1">
      <span data-slot="skeleton-lead" className={line} />
      <span data-slot="skeleton-lead" className={cn(line, 'w-4/5')} />
      <span data-slot="skeleton-lead" className={cn(line, 'w-2/3 sm:hidden')} />
    </Blocks>
  )
}

/** The two buttons of the visitor's hero while the session is read. */
function ActionBlocks() {
  return (
    <>
      <ActionSkeleton />
      <ActionSkeleton className="w-30" />
    </>
  )
}

/** The card of an account's points while the session is read: a name and three lines under each. */
function BenefitBlocks() {
  return (
    <Blocks className={benefitsFrameClass}>
      <div className="flex flex-col divide-y">
        {[0, 1].map((point) => (
          <div key={point} data-slot="skeleton-points" className={benefitClass}>
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </Blocks>
  )
}

/**
 * The platform's home page. Its hero speaks to who is there: a visitor reads what the platform
 * is, is offered an account and reads what it gives. Below, under the timeline that names them,
 * stand the published editions of every convention, the coming ones or the past ones, to anyone,
 * and the same editions on the map.
 */
export function LandingPage() {
  const { t } = useLingui()
  usePageTitle(t`Fantasy conventions, in one place`)
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const [params] = useSearchParams()
  const period: EditionListPeriod = params.get('editions') === 'past' ? 'past' : 'coming'

  // Most of the audience is no one signed in: while the session is read the hero keeps the
  // places of what a visitor is offered, so the list below does not move when the answer comes.
  const loading = status === 'loading'
  const visitor = !loading && !account

  return (
    <div data-slot="page" className="flex flex-col">
      {/* The artwork at the sides stands behind the hero, from the window's edges; it comes
          after the hero, so that its credits are read and reached after the hero's words. */}
      <div className="relative isolate">
        <header data-slot="hero" className={heroClass}>
          {/* The brief stands the card right beside the words, at the heading's own width. */}
          <div className={cn(heroColumnClass, 'lg:w-112 lg:flex-none')}>
            <h1 className={pageHeadingClass}>
              <Trans>Fantasy conventions, in one place</Trans>
            </h1>
            {loading ? (
              <LeadBlocks />
            ) : (
              visitor && (
                <p className={heroLeadClass}>
                  <Trans>
                    See what is coming, find a convention near you and buy a ticket. One account for
                    every convention.
                  </Trans>
                </p>
              )
            )}
            {(loading || visitor) && (
              <div className={heroActionsClass}>
                {loading ? (
                  <ActionBlocks />
                ) : (
                  <>
                    <Link to="/register" className={callToActionClass}>
                      <ArrowRightIcon aria-hidden />
                      <Trans>Create an account</Trans>
                    </Link>
                    <Link to="/login" className={secondaryActionClass}>
                      <PersonIcon aria-hidden />
                      <Trans>Sign in</Trans>
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
          {loading ? <BenefitBlocks /> : visitor && <AccountBenefits />}
        </header>
        <HeroArtwork artwork={HERO_ARTWORK} />
      </div>
      {/* Named by what it holds: its visible heading only invites to explore. */}
      <section
        aria-label={t`Convention editions`}
        className="page-column flex flex-col gap-3 pt-4 pb-4 lg:pb-1"
      >
        <PeriodTimeline period={period} />
        <EditionDirectory key={period} period={period} />
      </section>
      <EditionsOnMap period={period} />
    </div>
  )
}
