import { Trans } from '@lingui/react/macro'
import { type AdminStatistics } from '@opos/contract'
import { formatDateTime } from '@opos/i18n'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { activeLocale } from '../../../shared/lib/i18n'
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'

type Month = AdminStatistics['months'][number]

const CHART = { accounts: { color: 'var(--chart-1)' } } satisfies ChartConfig

/** A calendar month has no zone of its own: written as the same month everywhere. */
const written = (month: string, options: Intl.DateTimeFormatOptions) =>
  formatDateTime(new Date(`${month}-01T00:00:00Z`), activeLocale(), 'UTC', options)

const inFull = (month: string) => written(month, { month: 'long', year: 'numeric' })
const short = (month: string) => written(month, { month: 'short' })

/** What the pointer is over: the month and how many accounts were created in it. */
function MonthTooltip({
  active,
  payload,
  number,
}: {
  active?: boolean
  payload?: readonly { payload?: Month }[]
  number: (value: number) => string
}) {
  const month = payload?.[0]?.payload
  if (!active || !month) return null
  const count = number(month.accounts)
  return (
    <dl className="border-border/50 bg-background grid min-w-36 gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs shadow-xl">
      <dt className="font-medium">{inFull(month.month)}</dt>
      <dd className="tabular-nums">
        <Trans>New accounts: {count}</Trans>
      </dd>
    </dl>
  )
}

/**
 * The accounts created in each month, a bar a month, and under the chart the same numbers as a
 * table, for a reader no chart reaches.
 */
export function NewAccountsChart({
  months,
  number,
}: {
  months: Month[]
  number: (value: number) => string
}) {
  return (
    <>
      <ChartContainer config={CHART} className="aspect-auto h-56 w-full" aria-hidden>
        <BarChart data={months} margin={{ top: 8, right: 12, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={short}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={48}
            allowDecimals={false}
            tickFormatter={number}
          />
          <ChartTooltip content={<MonthTooltip number={number} />} />
          <Bar
            dataKey="accounts"
            fill="var(--color-accounts)"
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
      <details className="text-sm">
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
