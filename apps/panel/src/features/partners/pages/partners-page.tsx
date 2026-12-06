import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Partner, type PartnerSection, type PartnerSize } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  Button,
  buttonVariants,
  ErrorMessage,
  LinkRow,
  Loading,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  RowLink,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from '../../../shared/ui'
import { CatalogImage } from '../../catalog'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  partnerFileOptions,
  partnerSectionsOptions,
  partnersKey,
  updatePartnerOptions,
  updatePartnerSectionOptions,
} from '../api/partners'
import { placeAmongSize } from '../model/places'

/**
 * The partners of an edition (`/editions/:editionSlug/partners`), in the sections the organizers
 * name (docs/specs/0018-edition-partners.md, N1-N3): each section under its name, its partners in
 * a table in the order the edition’s page shows them, the large ones first. A member who may
 * change them moves a section, moves and hides a partner among those of its size here, and opens
 * a section's or a partner’s own page to change it. Reading needs editionPage>=read in the edition,
 * changing editionPage=write.
 */
export function PartnersPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`Partners`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).editionPage : 'none'
  const canRead = atLeast(level, 'read')
  const sections = useQuery({
    ...partnerSectionsOptions(api, edition?.id ?? ''),
    enabled: canRead,
  })

  if (isPending)
    return (
      <PageSkeleton title={<Trans>Partners</Trans>} description>
        <TableSkeleton columns={4} />
      </PageSkeleton>
    )
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canRead) return <NoPermissionView />

  const canWrite = atLeast(level, 'write')
  const base = `/${tenant.slug}/editions/${edition.slug}/partners`
  const held = sections.data ?? []
  return (
    <>
      <PageHeader
        title={<Trans>Partners</Trans>}
        description={edition.name}
        actions={
          canWrite && (
            <>
              <Link to={`${base}/sections/new`} className={buttonVariants({ variant: 'outline' })}>
                <PlusIcon data-icon="inline-start" />
                <Trans>New section</Trans>
              </Link>
              {held.length > 0 && (
                <Link to={`${base}/new`} className={buttonVariants()}>
                  <PlusIcon data-icon="inline-start" />
                  <Trans>New partner</Trans>
                </Link>
              )}
            </>
          )
        }
      />
      <Section title={<Trans>What partners are</Trans>}>
        <p className="max-w-2xl text-sm">
          <Trans>
            The partners stand at the end of the edition’s page, in the sections you name here, such
            as sponsors or media partners. In each section the large partners stand at the top, the
            medium ones under them and the small ones last.
          </Trans>
        </p>
      </Section>
      {sections.isPending ? (
        <Loading>
          <TableSkeleton columns={canWrite ? 5 : 4} />
        </Loading>
      ) : sections.isError ? (
        <ErrorMessage error={sections.error} />
      ) : held.length === 0 ? (
        <p className="text-sm">
          <Trans>
            The edition has no partner sections yet. Add a section first, then the partners in it.
          </Trans>
        </p>
      ) : (
        held.map((section, index) => (
          <SectionOfPartners
            key={section.id}
            editionId={edition.id}
            section={section}
            place={index + 1}
            last={index === held.length - 1}
            base={canWrite ? base : undefined}
          />
        ))
      )}
    </>
  )
}

/** The words of a size, as the list shows it. */
function SizeLabel({ size }: { size: PartnerSize }) {
  if (size === 'large') return <Trans context="a partner">Large</Trans>
  if (size === 'medium') return <Trans context="a partner">Medium</Trans>
  return <Trans context="a partner">Small</Trans>
}

/**
 * A section under its name, with its partners in a table. `base` is the address of the partners
 * for a member who may change them; a reader gets no links and no actions.
 */
function SectionOfPartners({
  editionId,
  section,
  place,
  last,
  base,
}: {
  editionId: string
  section: PartnerSection
  place: number
  last: boolean
  base: string | undefined
}) {
  const { t } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const name = section.name
  const move = useMutation({
    ...updatePartnerSectionOptions(api),
    meta: { success: msg`The section is moved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: partnersKey(api) }),
  })
  const moveTo = (position: number) =>
    move.mutate({ params: { editionId, sectionId: section.id }, body: { position } })

  return (
    <Section title={section.name}>
      {base && (
        <div className="flex flex-wrap gap-2">
          <Link to={`${base}/new?section=${section.id}`} className={buttonVariants()}>
            <PlusIcon data-icon="inline-start" />
            <Trans>Add a partner</Trans>
          </Link>
          <Link
            to={`${base}/sections/${section.id}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            <Trans>Edit the section</Trans>
          </Link>
          {place > 1 && (
            <Button variant="outline" disabled={move.isPending} onClick={() => moveTo(place - 1)}>
              <Trans>Move the section up</Trans>
            </Button>
          )}
          {!last && (
            <Button variant="outline" disabled={move.isPending} onClick={() => moveTo(place + 1)}>
              <Trans>Move the section down</Trans>
            </Button>
          )}
        </div>
      )}
      {section.partners.length === 0 ? (
        <p className="text-sm">
          <Trans>No partner stands in this section yet.</Trans>
        </p>
      ) : (
        <Table>
          <caption className="sr-only">
            {t({ message: `Partners of ${name}`, context: 'a section of partners' })}
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                <Trans context="a partner">Logo</Trans>
              </TableHead>
              <TableHead scope="col">
                <Trans context="a partner">Name</Trans>
              </TableHead>
              <TableHead scope="col">
                <Trans context="a partner">Size</Trans>
              </TableHead>
              <TableHead scope="col">
                <Trans context="a partner">Link</Trans>
              </TableHead>
              {base && (
                <TableHead scope="col">
                  <Trans>Actions</Trans>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {section.partners.map((partner) => (
              <PartnerRow
                key={partner.id}
                editionId={editionId}
                partner={partner}
                listed={section.partners}
                to={base && `${base}/${partner.id}`}
              />
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  )
}

/** One partner in the table: its name, its size and its link, and its place and hiding. */
function PartnerRow({
  editionId,
  partner,
  listed,
  to,
}: {
  editionId: string
  partner: Partner
  listed: Partner[]
  to: string | undefined
}) {
  const { t } = useLingui()
  const name = partner.name
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const params = { editionId, partnerId: partner.id }
  const update = useMutation({
    ...updatePartnerOptions(api),
    meta: { success: msg`The partner is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: partnersKey(api) }),
  })
  const up = placeAmongSize(listed, partner.id, 'up')
  const down = placeAmongSize(listed, partner.id, 'down')
  const action = (label: ReactNode, body: { position: number } | { hidden: boolean }) => (
    <Button
      variant="outline"
      disabled={update.isPending}
      onClick={() => update.mutate({ params, body })}
    >
      {label}
    </Button>
  )

  return (
    <LinkRow to={to}>
      <TableCell className="w-36 py-2">
        {partner.logo ? (
          <CatalogImage
            file={partnerFileOptions(api, editionId, partner.logo.fileId, 'small')}
            width={partner.logo.width}
            height={partner.logo.height}
            alt={t`Logo of ${name}`}
            className="bg-card h-16 w-auto max-w-32 object-contain"
          />
        ) : (
          <span className="border-input text-muted-foreground flex h-16 w-24 items-center justify-center rounded-md border border-dashed text-xs">
            <Trans>No logo</Trans>
          </span>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          {to ? <RowLink to={to}>{partner.name}</RowLink> : <span>{partner.name}</span>}
          {partner.hidden && (
            <Badge variant="outline">
              <Trans>Hidden from the page</Trans>
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell>
        <SizeLabel size={partner.size} />
      </TableCell>
      <TableCell className="max-w-64 truncate">{partner.url ?? '—'}</TableCell>
      {to && (
        <TableCell>
          <div className="flex flex-wrap gap-2">
            {up !== null && action(<Trans>Move up</Trans>, { position: up })}
            {down !== null && action(<Trans>Move down</Trans>, { position: down })}
            {action(
              partner.hidden ? <Trans>Show on the page</Trans> : <Trans>Hide from the page</Trans>,
              { hidden: !partner.hidden },
            )}
          </div>
        </TableCell>
      )}
    </LinkRow>
  )
}
