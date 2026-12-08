import { Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod } from '@opos/contract'
import { useInfiniteQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { useState } from 'react'
import { Button, ErrorMessage, Loading } from '../../../shared/ui'
import { editionListOptions } from '../api/conventions'
import { useConventionTime } from '../hooks/use-convention-time'
import { type EditionGroup, editionGroups } from '../model/edition-groups'
import { EditionCard } from './edition-card'
import {
  EditionDirectorySkeleton,
  entryListClass,
  groupClass,
  groupHeadingWidthClass,
} from './edition-directory-skeleton'

/** One part of the list of every convention's editions, read a page at a time. */
export function useListedEditions(period: EditionListPeriod) {
  const list = useInfiniteQuery(editionListOptions(period))
  return { list, editions: list.data?.pages.flatMap((page) => page.editions) ?? [] }
}

/** The heading of a group: the editions under way, a month with its year, or a year. */
function GroupHeading({ group }: { group: EditionGroup }) {
  // A month's name is the same in every zone.
  const time = useConventionTime('UTC')
  if (group.key === 'now') return <Trans>Under way now</Trans>
  if (group.key.length === 4) return group.key
  const { name, year } = time.month(group.key)
  return (
    <>
      {name}{' '}
      <span className="lg:text-muted-foreground lg:text-[0.9375rem] lg:font-semibold lg:tracking-normal">
        {year}
      </span>
    </>
  )
}

/**
 * The published editions of every convention, for the portal's home page, one part at a time:
 * the coming ones under the month they start in, those under way first, or the past ones under
 * their year. More of the part is read when asked for.
 */
export function EditionDirectory({ period }: { period: EditionListPeriod }) {
  const { t } = useLingui()
  const { list, editions } = useListedEditions(period)
  const [now] = useState(() => new Date())

  return (
    <section
      aria-label={period === 'coming' ? t`Coming editions` : t`Past editions`}
      className="flex flex-col gap-6.5 lg:gap-8"
    >
      {list.isPending ? (
        <Loading>
          <EditionDirectorySkeleton />
        </Loading>
      ) : list.isError && editions.length === 0 ? (
        <ErrorMessage error={list.error} />
      ) : editions.length === 0 ? (
        <p>
          {period === 'coming' ? (
            <Trans>No edition is coming yet.</Trans>
          ) : (
            <Trans>No edition has ended yet.</Trans>
          )}
        </p>
      ) : (
        <Groups groups={editionGroups(editions, period, now)} now={now} past={period === 'past'} />
      )}
      {list.isFetchNextPageError && <ErrorMessage error={list.error} />}
      {list.hasNextPage && (
        <Button
          variant="outline"
          className="self-start"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          <Trans>Show more</Trans>
        </Button>
      )}
    </section>
  )
}

/** The groups of a part of the list, each under its heading. */
function Groups({ groups, now, past }: { groups: EditionGroup[]; now: Date; past: boolean }) {
  return (
    <>
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`editions-${group.key}`} className={groupClass}>
          <h2
            id={`editions-${group.key}`}
            className={cn(
              'text-[1.0625rem] leading-snug font-bold lg:flex lg:flex-col lg:text-2xl lg:leading-[1.15] lg:font-extrabold lg:tracking-[-0.01em]',
              groupHeadingWidthClass,
            )}
          >
            <GroupHeading group={group} />
          </h2>
          <ul className={entryListClass}>
            {group.editions.map((edition) => (
              <EditionCard key={edition.id} edition={edition} now={now} past={past} />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
