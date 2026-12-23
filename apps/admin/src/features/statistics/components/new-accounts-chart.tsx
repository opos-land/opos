import { Trans, useLingui } from '@lingui/react/macro'
import { type AdminStatistics } from '@opos/contract'
import { formatDateTime } from '@opos/i18n'
import { cn } from 'cn'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { activeLocale } from '../../../shared/lib/i18n'
import {
  Blocks,
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'

type Month = AdminStatistics['months'][number]

/** The size of the chart, shared with its wait. */
const CHART_SIZE_CLASSES = 'h-56 w-full'

const CHART = { accounts: { color: 'var(--chart-1)' } } satisfies ChartConfig

/** A calendar month has no zone of its own: written as the same month everywhere. */
const written = (month: string, options: Intl.DateTimeFormatOptions) =>
  formatDateTime(new Date(`${month}-01T00:00:00Z`), activeLocale(), 'UTC', options)

const inFull = (month: string) => written(month, { month: 'long', year: 'numeric' })
const short = (month: string) => written(month, { month: 'short' })

/**
 * The accounts created in each month, a bar a month, and under the chart the same numbers as a
 * table, for a reader no chart reaches.
 */
export function NewAccountsChart({ months }: { months: Month[] }) {
  const { t, i18n } = useLingui()
  const number = (value: number) => i18n.number(value)

  return (
    <>
      <ChartContainer config={CHART} className={cn('aspect-auto', CHART_SIZE_CLASSES)} aria-hidden>
        <BarChart
          data={months}
          margin={{ top: 8, right: 12, left: 0 }}
          // Hidden from a screen reader, so no stop for the keyboard either.
          accessibilityLayer={false}
        >
          <CartesianGrid vertical={false} />
          {/* An axis is drawn anew only when one of its props changes, so each gets its format as a
              new function: they follow a change of the language. */}
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(month: string) => short(month)}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={48}
            allowDecimals={false}
            tickFormatter={number}
          />
          <ChartTooltip
            cursor={{ stroke: 'none' }}
            content={
              <ChartTooltipContent
                labelFormatter={(month) => typeof month === 'string' && inFull(month)}
                formatter={(value) => {
                  const count = number(Number(value))
                  return t`New accounts: ${count}`
                }}
              />
            }
          />
          <Bar
            dataKey="accounts"
            fill="var(--color-accounts)"
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
      <details className="text-body">
        <summary className="w-fit cursor-pointer underline">
          <Trans>The months as a table</Trans>
        </summary>
        <Table className="mt-2">
          <caption className="sr-only">
            <Trans>New accounts of each month</Trans>
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                <Trans>Month</Trans>
              </TableHead>
              <TableHead scope="col" className="text-right">
                <Trans>New accounts</Trans>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map(({ month, accounts }) => (
              <TableRow key={month}>
                <TableHead scope="row" className="font-normal">
                  {inFull(month)}
                </TableHead>
                <TableCell className="text-right tabular-nums">{number(accounts)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </>
  )
}

/** The chart and the line under it while the numbers are asked for. */
export function NewAccountsChartSkeleton() {
  return (
    <Blocks className="flex flex-col gap-4">
      <Skeleton className={CHART_SIZE_CLASSES} />
      <Skeleton className="h-5 w-40" />
    </Blocks>
  )
}
