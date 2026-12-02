import { Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod, type ListedEdition, type ScheduleItem } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { Heart, Ticket } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import {
  buttonVariants,
  Page,
  plateButtonClass,
  plateOutlineButtonClass,
  PageTab,
  PageTabs,
} from '../../../shared/ui'
import {
  daysUntil,
  EditionDirectory,
  EditionsOnMap,
  underWay,
  useConventionTime,
  useListedEditions,
} from '../../conventions'
import {
  editionKey,
  itemsByEdition,
  NextInSchedule,
  nextItems,
  scheduleOptions,
} from '../../schedule'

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
          <Heart aria-hidden className={icon} />
          <Trans>Your own schedule</Trans>
        </dt>
        <dd className={text}>
          <Trans>Like programme items and they line up into a schedule with their hours.</Trans>
        </dd>
      </div>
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
    </dl>
  )
}

/**
 * What the folder says of the edition the next liked item belongs to: in how many days it starts,
 * or until when it lasts. Nothing while the list of coming editions does not hold that edition.
 */
function EditionAhead({ edition, now }: { edition: ListedEdition; now: Date }) {
  const time = useConventionTime(edition.tenant.timezone)
  const name = edition.name
  if (underWay(edition, now)) {
    const lastDay = time.shortDate(edition.endsAt)
    return (
      <Trans>
        {name} is under way until {lastDay}.
      </Trans>
    )
  }
  const days = daysUntil(edition.startsAt, edition.tenant.timezone, now)
  if (days < 0) return null
  const inDays = time.inDays(days)
  return (
    <Trans>
      {name} starts {inDays}.
    </Trans>
  )
}

/**
 * The platform's home page. Its folder speaks to who is there: a visitor reads what the platform
 * is and is offered an account; a signed-in account sees the next items of its schedule. Below,
 * under the tabs of the folder, stand the published editions of every convention, the coming ones
 * or the past ones, to anyone.
 */
export function LandingPage() {
  const { t } = useLingui()
  usePageTitle(t`Fantasy conventions, in one place`)
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const [params] = useSearchParams()
  const period: EditionListPeriod = params.get('editions') === 'past' ? 'past' : 'coming'
  const [now] = useState(() => new Date())
  const pointsId = useId()

  const schedule = useQuery({ ...scheduleOptions(), enabled: account !== null })
  const liked: ScheduleItem[] = (account && schedule.data) || []
  const next = nextItems(liked, now)
  const counts = itemsByEdition(liked)
  const coming = useListedEditions('coming').editions
  const ahead = next[0]
    ? coming.find(
        (edition) =>
          edition.tenant.slug === next[0]!.tenant.slug && edition.slug === next[0]!.edition.slug,
      )
    : undefined

  const visitor = status !== 'loading' && !account
  let title: ReactNode = <Trans>Fantasy conventions, in one place</Trans>
  let lead: ReactNode
  if (visitor) {
    lead = (
      <Trans>
        See what is coming, build your own schedule from the programme and buy a ticket. One account
        for every convention.
      </Trans>
    )
  } else if (account && schedule.isSuccess) {
    if (next.length > 0) {
      title = <Trans>The next in your schedule</Trans>
      lead = ahead && <EditionAhead edition={ahead} now={now} />
    } else {
      title =
        liked.length === 0 ? (
          <Trans>Your schedule is still empty</Trans>
        ) : (
          <Trans>Nothing ahead in your schedule</Trans>
        )
      lead = (
        <Trans>
          Open a convention’s programme and like the items you want to go to. The next ones will
          show here.
        </Trans>
      )
    }
  }

  return (
    <Page
      width="wide"
      title={title}
      lead={lead}
      extra={next.length > 0 && <NextInSchedule items={next} now={now} />}
      actions={
        visitor ? (
          <>
            <Link to="/register" className={plateButtonClass}>
              <Trans>Create an account</Trans>
            </Link>
            <Link to="/login" className={plateOutlineButtonClass}>
              <Trans>Sign in</Trans>
            </Link>
          </>
        ) : (
          liked.length > 0 && (
            <Link to="/schedule" className={plateOutlineButtonClass}>
              <Trans>See the whole schedule</Trans>
            </Link>
          )
        )
      }
      aside={visitor && <AccountPoints onPlate />}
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
      <EditionDirectory
        key={period}
        period={period}
        planned={
          account
            ? (edition) => counts.get(editionKey(edition.tenant.slug, edition.slug)) ?? 0
            : undefined
        }
      />
    </Page>
  )
}
