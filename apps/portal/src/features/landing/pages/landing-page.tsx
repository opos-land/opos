import { Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod } from '@opos/contract'
import { cn } from 'cn'
import { Ticket, UserRound } from 'lucide-react'
import { useId } from 'react'
import { Link, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import {
  Blocks,
  buttonVariants,
  Page,
  plateButtonClass,
  plateOutlineButtonClass,
  PageTab,
  PageTabs,
  Skeleton,
  SKELETON_CLASSES,
} from '../../../shared/ui'
import { EditionDirectory, EditionsOnMap } from '../../conventions'

/** What an account gives an attendee, in two points: a visitor reads them before signing up. */
function AccountPoints({ onPlate = false }: { onPlate?: boolean }) {
  // In the folder one line parts the points, with none above or below them.
  const point = onPlate ? 'py-4 first:pt-0 last:pb-0' : 'flex flex-col gap-0.5'
  const text = onPlate ? 'text-plate-foreground/85 mt-0.5' : 'text-muted-foreground'
  const icon = onPlate ? 'text-highlight size-4.5 shrink-0' : 'text-mark size-4.5 shrink-0'
  return (
    <dl
      className={
        onPlate ? 'divide-plate-foreground/20 flex flex-col divide-y' : 'flex flex-col gap-3'
      }
    >
      <div className={point}>
        <dt className="flex items-center gap-2 font-bold">
          <Ticket aria-hidden className={icon} />
          <Trans>Tickets at hand</Trans>
        </dt>
        <dd className={text}>
          <Trans>
            An order from a convention’s shop waits on the convention’s page once you sign in, and
            in the confirmation email.
          </Trans>
        </dd>
      </div>
      <div className={point}>
        <dt className="flex items-center gap-2 font-bold">
          <UserRound aria-hidden className={icon} />
          <Trans>A profile of your own</Trans>
        </dt>
        <dd className={text}>
          <Trans>
            Publish a public name, an avatar and what you are into, when you want other fans to find
            you.
          </Trans>
        </dd>
      </div>
    </dl>
  )
}

/** The plate's ink for a block that stands for a part of the folder which comes with the session. */
const PLATE_BLOCK = 'bg-plate-foreground/15'

/**
 * The visitor's lead while the session is read: the lines the real lead wraps to, three on a phone
 * and two on a wider screen, as spans, since a lead is a line of text.
 */
function LeadBlocks() {
  const line = cn(SKELETON_CLASSES, PLATE_BLOCK, 'block h-5 lg:h-6')
  return (
    <Blocks inline className="flex flex-col gap-1.5 lg:gap-2">
      <span data-slot="skeleton-lead" className={line} />
      <span data-slot="skeleton-lead" className={cn(line, 'w-4/5')} />
      <span data-slot="skeleton-lead" className={cn(line, 'w-2/3 sm:hidden')} />
    </Blocks>
  )
}

/** The two buttons of the visitor's plate while the session is read. */
function ActionBlocks() {
  return (
    <>
      <Blocks>
        <Skeleton
          data-slot="skeleton-action"
          className={cn(PLATE_BLOCK, 'h-11 w-40 lg:h-12 lg:w-44')}
        />
      </Blocks>
      <Blocks>
        <Skeleton data-slot="skeleton-action" className={cn(PLATE_BLOCK, 'h-11 w-24 lg:h-12')} />
      </Blocks>
    </>
  )
}

/** The aside's two points while the session is read: a name and three lines under each. */
function PointBlocks() {
  return (
    <Blocks className="divide-plate-foreground/20 flex flex-col divide-y">
      {[0, 1].map((point) => (
        <div
          key={point}
          data-slot="skeleton-points"
          className="flex flex-col gap-0.5 py-4 first:pt-0 last:pb-0"
        >
          <Skeleton className={cn(PLATE_BLOCK, 'h-6 w-2/3')} />
          <div className="mt-0.5 flex flex-col gap-1.5">
            <Skeleton className={cn(PLATE_BLOCK, 'h-5 w-full')} />
            <Skeleton className={cn(PLATE_BLOCK, 'h-5 w-full')} />
            <Skeleton className={cn(PLATE_BLOCK, 'h-5 w-1/2')} />
          </div>
        </div>
      ))}
    </Blocks>
  )
}

/**
 * The platform's home page. Its folder speaks to who is there: a visitor reads what the platform
 * is and is offered an account. Below, under the tabs of the folder, stand the published editions
 * of every convention, the coming ones or the past ones, to anyone.
 */
export function LandingPage() {
  const { t } = useLingui()
  usePageTitle(t`Fantasy conventions, in one place`)
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const [params] = useSearchParams()
  const period: EditionListPeriod = params.get('editions') === 'past' ? 'past' : 'coming'
  const pointsId = useId()

  // Most of the audience is no one signed in: while the session is read the plate keeps the
  // places of what a visitor is offered, so the list below does not move when the answer comes.
  const loading = status === 'loading'
  const visitor = !loading && !account

  return (
    <Page
      width="wide"
      title={<Trans>Fantasy conventions, in one place</Trans>}
      lead={
        loading ? (
          <LeadBlocks />
        ) : (
          visitor && (
            <Trans>
              See what is coming, find a convention near you and buy a ticket. One account for every
              convention.
            </Trans>
          )
        )
      }
      actions={
        loading ? (
          <ActionBlocks />
        ) : (
          visitor && (
            <>
              <Link to="/register" className={plateButtonClass}>
                <Trans>Create an account</Trans>
              </Link>
              <Link to="/login" className={plateOutlineButtonClass}>
                <Trans>Sign in</Trans>
              </Link>
            </>
          )
        )
      }
      aside={loading ? <PointBlocks /> : visitor && <AccountPoints onPlate />}
      below={
        <>
          <EditionsOnMap period={period} />
          {visitor && (
            // A wide screen says the same beside the folder's heading.
            <div className="page-column pb-8 lg:hidden">
              <section aria-labelledby={pointsId} className="flex flex-col gap-3 border-t pt-6">
                <h2 id={pointsId} className="text-xl leading-tight font-extrabold text-balance">
                  <Trans>One account for every convention</Trans>
                </h2>
                <AccountPoints />
                <Link to="/register" className={`${buttonVariants()} mt-1 self-start`}>
                  <Trans>Create an account</Trans>
                </Link>
              </section>
            </div>
          )}
        </>
      }
      tabs={
        <PageTabs label={t`Editions`}>
          <PageTab to={{ search: '' }} current={period === 'coming'}>
            <Trans>Coming</Trans>
          </PageTab>
          <PageTab to={{ search: '?editions=past' }} current={period === 'past'}>
            <Trans>Past</Trans>
          </PageTab>
        </PageTabs>
      }
    >
      <EditionDirectory key={period} period={period} />
    </Page>
  )
}
