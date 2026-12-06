import { Trans, useLingui } from '@lingui/react/macro'
import { formatDateTime } from '@opos/i18n'
import { useSuspenseQuery } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { Link } from 'react-router'
import { activeLocale } from '../../../shared/lib/i18n'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  buttonVariants,
  LinkRow,
  PageHeader,
  RowLink,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'
import { conventionsOptions } from '../api/conventions'

/**
 * `/`: every convention, with its address, whether it is suspended and when it was created, in
 * its own time zone as every date of a tenant reads (docs/ARCHITECTURE.md, Localization).
 * AdminGate has the answer before this renders.
 */
export function ConventionsPage() {
  const { t } = useLingui()
  usePageTitle(t`Conventions`)
  const { data: conventions } = useSuspenseQuery(conventionsOptions())

  return (
    <main className="py-6">
      <PageHeader
        title={<Trans>Conventions</Trans>}
        description={<Trans>Every convention on the platform, by name.</Trans>}
        actions={
          <Link to="/conventions/new" className={buttonVariants()}>
            <PlusIcon data-icon="inline-start" />
            <Trans>New convention</Trans>
          </Link>
        }
      />
      <Section title={<Trans>Every convention</Trans>}>
        {conventions.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            <Trans>No convention has been created yet.</Trans>
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Trans>Name</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Web address</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Status</Trans>
                </TableHead>
                <TableHead>
                  <Trans>Created</Trans>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {conventions.map((convention) => (
                <LinkRow key={convention.id} to={`/conventions/${convention.id}`}>
                  <TableCell>
                    <RowLink to={`/conventions/${convention.id}`}>{convention.name}</RowLink>
                  </TableCell>
                  <TableCell>
                    <code>{convention.slug}</code>
                  </TableCell>
                  <TableCell>
                    {convention.suspendedAt ? (
                      <Badge variant="destructive">
                        <Trans comment="The state of a convention the admin suspended">
                          Suspended
                        </Trans>
                      </Badge>
                    ) : (
                      <Badge variant="secondary">
                        <Trans comment="The state of a convention that is not suspended">
                          Active
                        </Trans>
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {formatDateTime(
                      new Date(convention.createdAt),
                      activeLocale(),
                      convention.timezone,
                    )}
                  </TableCell>
                </LinkRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </main>
  )
}
