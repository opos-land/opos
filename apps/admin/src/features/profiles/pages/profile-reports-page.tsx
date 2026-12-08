import { Trans, useLingui } from '@lingui/react/macro'
import { type profileReportStates } from '@opos/contract'
import { publicName } from '@opos/i18n/names'
import { reportReasonNames } from '@opos/i18n/profiles'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Button,
  ErrorMessage,
  FormField,
  LinkRow,
  Loading,
  NativeSelect,
  NativeSelectOption,
  PageHeader,
  Section,
  RowLink,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from '../../../shared/ui'
import { profileReportsOptions } from '../api/profiles'
import { privateName, shownMoment } from '../model/shown'

type State = (typeof profileReportStates)[number]

/**
 * `/profile-reports`: the reports of profiles, the open ones first shown and the closed ones when
 * asked, the newest on top and the older ones a page at a time. A row names the account by its
 * public name and its first and last name, and opens its report
 * (docs/specs/0016-public-profile.md, T1; docs/specs/0017-public-name.md, F2).
 */
export function ProfileReportsPage() {
  const { t, i18n } = useLingui()
  usePageTitle(t`Profile reports`)
  const [state, setState] = useState<State>('open')
  const reports = useInfiniteQuery(profileReportsOptions(state))
  const listed = reports.data?.pages.flat() ?? []

  return (
    <main className="py-6">
      <PageHeader
        title={<Trans>Profile reports</Trans>}
        description={<Trans>What anyone reported of a published profile, the newest first.</Trans>}
      />
      <div className="mb-4 max-w-xs">
        <FormField label={t`Show`}>
          {(control) => (
            <NativeSelect
              {...control}
              value={state}
              onChange={(event) => setState(event.target.value as State)}
            >
              <NativeSelectOption value="open">{t`Open reports`}</NativeSelectOption>
              <NativeSelectOption value="closed">{t`Closed reports`}</NativeSelectOption>
            </NativeSelect>
          )}
        </FormField>
      </div>
      <Section title={state === 'open' ? t`Open reports` : t`Closed reports`}>
        {reports.isPending ? (
          <Loading>
            <TableSkeleton columns={6} />
          </Loading>
        ) : reports.isError ? (
          <ErrorMessage error={reports.error} />
        ) : listed.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {state === 'open' ? (
              <Trans>No report is open.</Trans>
            ) : (
              <Trans>No report is closed.</Trans>
            )}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Trans>Profile of</Trans>
                </TableHead>
                <TableHead>
                  <Trans>First and last name</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Reason</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Note</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Email address of the sender</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Sent</Trans>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listed.map((report) => (
                <LinkRow key={report.id} to={`/profile-reports/${report.id}`}>
                  <TableCell>
                    <RowLink to={`/profile-reports/${report.id}`}>
                      {publicName(i18n, report.account)}
                    </RowLink>
                  </TableCell>
                  <TableCell>{privateName(report.account)}</TableCell>
                  <TableCell>{i18n._(reportReasonNames[report.reason]!)}</TableCell>
                  <TableCell className="max-w-xs truncate">{report.note}</TableCell>
                  <TableCell>{report.email}</TableCell>
                  <TableCell>{shownMoment(report.createdAt)}</TableCell>
                </LinkRow>
              ))}
            </TableBody>
          </Table>
        )}
        {reports.hasNextPage && (
          <Button
            variant="outline"
            className="self-start"
            disabled={reports.isFetchingNextPage}
            onClick={() => void reports.fetchNextPage()}
          >
            <Trans>Show older reports</Trans>
          </Button>
        )}
      </Section>
    </main>
  )
}
