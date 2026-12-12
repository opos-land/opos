import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  type AgeBand,
  type AgeBandSetting,
  type CustomField,
  type EditionShop,
  updateEditionShopSchema,
} from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { AGE_BAND_LABELS } from '../../../shared/lib/age-bands'
import { changedFrom } from '../../../shared/lib/changes'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  Button,
  buttonVariants,
  CheckboxField,
  ErrorMessage,
  FieldSet,
  FormField,
  FormSkeleton,
  Input,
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
  Textarea,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { editionShopOptions, updateEditionShopOptions } from '../../shop'
import { atLeast, useCurrentTenant } from '../../tenants'
import { catalogKey, customFieldsOptions, updateCustomFieldOptions } from '../api/catalog'
import { ListActions } from '../components/list-actions'
import { SensitiveDataNotice } from '../components/sensitive-data-notice'
import { ageBandSettingsBody, ageBandsBody, type BandDraft, shownBands } from '../model/age-bands'

/**
 * What an edition asks of a ticket holder (`/editions/:editionSlug/ticket-holders`): the ages that
 * divide its three age bands, the guardian consent form a teen's guardian prints, and its custom
 * fields, with the link to the page of a new one for a member who may add. Reading needs
 * tickets>=read in the edition, changing tickets=write.
 */
export function TicketHoldersPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`Custom fields`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).tickets : 'none'
  const canRead = atLeast(level, 'read')
  const shop = useQuery({ ...editionShopOptions(api, edition?.id ?? ''), enabled: canRead })
  const fields = useQuery({ ...customFieldsOptions(api, edition?.id ?? ''), enabled: canRead })

  if (isPending)
    return (
      <PageSkeleton title={<Trans>Custom fields</Trans>} description>
        <Section title={<Trans>Custom fields</Trans>}>
          <TableSkeleton columns={2} />
        </Section>
      </PageSkeleton>
    )
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canRead) return <NoPermissionView />

  const canWrite = atLeast(level, 'write')
  // The waits of the sections are one: while any shows, the page announces it once.
  const waiting = shop.isPending || fields.isPending
  return (
    <Loading active={waiting}>
      <PageHeader title={<Trans>Custom fields</Trans>} description={edition.name} />
      <Section title={<Trans>Age bands</Trans>}>
        {shop.isPending ? (
          <Loading>
            <FormSkeleton fields={3} action={canWrite} />
          </Loading>
        ) : shop.isError ? (
          <ErrorMessage error={shop.error} />
        ) : (
          <AgeBands
            // What the edition holds by now fills the form anew.
            key={JSON.stringify([
              shop.data.ageBands,
              shop.data.ageBandSettings,
              shop.data.guardianConsentFormUrl,
            ])}
            shop={shop.data}
            editionId={edition.id}
            canWrite={canWrite}
          />
        )}
      </Section>
      <Section title={<Trans>Custom fields</Trans>}>
        <p className="max-w-2xl text-sm">
          <Trans>
            What the checkout asks a ticket holder beyond the name, the email and the age band, in
            the order below. The answers stay with the order, in your convention.
          </Trans>
        </p>
        <SensitiveDataNotice />
        {fields.isPending ? (
          <Loading>
            <TableSkeleton columns={canWrite ? 3 : 2} />
          </Loading>
        ) : fields.isError ? (
          <ErrorMessage error={fields.error} />
        ) : (
          <CustomFields
            fields={fields.data}
            canWrite={canWrite}
            base={`/${tenant.slug}/editions/${edition.slug}/ticket-holders/custom-fields`}
          />
        )}
      </Section>
    </Loading>
  )
}

/** The label of the message field of each band, which names the band for assistive technology. */
const BAND_MESSAGE_LABELS: Record<AgeBand, MessageDescriptor> = {
  child: msg`Message for a child`,
  teen: msg`Message for a teen`,
  adult: msg`Message for an adult`,
  senior: msg`Message for a senior`,
}

const NO_BAND: BandDraft = { blocked: false, message: '' }

/**
 * The ages that divide the age bands, the message and the block of each band, and the guardian
 * consent form's address (docs/specs/0026-age-band-messages-and-blocks.md).
 */
function AgeBands({
  shop,
  editionId,
  canWrite,
}: {
  shop: EditionShop
  editionId: string
  canWrite: boolean
}) {
  const { t } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const [teen, setTeen] = useState(shop.ageBands ? String(shop.ageBands.teenFromAge) : '')
  const [adult, setAdult] = useState(shop.ageBands ? String(shop.ageBands.adultFromAge) : '')
  const [senior, setSenior] = useState(
    shop.ageBands?.seniorFromAge != null ? String(shop.ageBands.seniorFromAge) : '',
  )
  const [form, setForm] = useState(shop.guardianConsentFormUrl ?? '')
  const [bands, setBands] = useState<Record<AgeBand, BandDraft>>(() => ({
    child: draftOf(shop.ageBandSettings?.child),
    teen: draftOf(shop.ageBandSettings?.teen),
    adult: draftOf(shop.ageBandSettings?.adult),
    senior: draftOf(shop.ageBandSettings?.senior),
  }))
  const [problem, setProblem] = useState<'ages' | 'form' | null>(null)
  const [unfinished, setUnfinished] = useState<AgeBand[]>([])
  const update = useMutation({
    ...updateEditionShopOptions(api),
    meta: { success: msg`The age bands are saved.` },
    onSuccess: (saved) =>
      queryClient.setQueryData(editionShopOptions(api, editionId).queryKey, saved),
  })
  const shown = shownBands(teen, adult, senior)
  const change = (band: AgeBand, changes: Partial<BandDraft>) =>
    setBands((held) => ({ ...held, [band]: { ...held[band], ...changes } }))

  const save = () => {
    const ages = ageBandsBody(teen, adult, senior)
    const link = updateEditionShopSchema.safeParse({ guardianConsentFormUrl: form.trim() || null })
    const settings = shop.ageBandSettings
      ? ageBandSettingsBody(shop.ageBandSettings, bands, shown)
      : { body: {}, invalid: [] }
    setProblem(!ages ? 'ages' : !link.success ? 'form' : null)
    setUnfinished(settings.invalid)
    if (ages && link.success && settings.invalid.length === 0) {
      // Only what was changed here: the rest stays as someone else may have set it meanwhile.
      update.mutate({
        params: { editionId },
        body: changedFrom(shop, {
          ...ages,
          ...link.data,
          ...(Object.keys(settings.body).length > 0 && { ageBandSettings: settings.body }),
        }),
      })
    }
  }

  return (
    <form
      noValidate
      className="flex max-w-lg flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <p className="text-sm">
        <Trans>
          A ticket holder is a child, a teen, an adult or, when you set a senior age, a senior by
          their age on the first day of the edition. A child enters with a guardian present, a teen
          with a guardian’s written consent brought on paper.
        </Trans>
      </p>
      <FieldSet disabled={!canWrite}>
        <FormField
          label={t`A teen from the age of`}
          hint={t`Anyone younger is a child.`}
          error={
            problem === 'ages' &&
            t`Enter the ages as whole numbers, each higher than the one before, or leave the first two empty.`
          }
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              value={teen}
              onChange={(event) => setTeen(event.target.value)}
            />
          )}
        </FormField>
        <FormField label={t`An adult from the age of`}>
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              value={adult}
              aria-invalid={problem === 'ages' ? true : undefined}
              onChange={(event) => setAdult(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label={t`A senior from the age of`}
          hint={t`Optional. Without it every ticket holder from the adult age is an adult.`}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              value={senior}
              aria-invalid={problem === 'ages' ? true : undefined}
              onChange={(event) => setSenior(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label={t`Web address of the guardian consent form`}
          hint={t`A form for a teen’s guardian to print and sign, linked from the checkout. Leave it empty for none.`}
          error={problem === 'form' && t`Enter a web address that starts with https:// or http://.`}
        >
          {(control) => (
            <Input
              {...control}
              type="url"
              value={form}
              onChange={(event) => setForm(event.target.value)}
            />
          )}
        </FormField>
      </FieldSet>
      {shown.map((band) => (
        <FieldSet key={band} disabled={!canWrite}>
          <legend className="mb-2 text-sm font-medium">{t(AGE_BAND_LABELS[band])}</legend>
          <FormField
            label={t(BAND_MESSAGE_LABELS[band])}
            hint={t`Shown in the checkout once this age band is chosen, up to 1000 characters.`}
            error={unfinished.includes(band) && t`A blocked band needs a message.`}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                maxLength={1000}
                value={bands[band].message}
                onChange={(event) => change(band, { message: event.target.value })}
              />
            )}
          </FormField>
          <CheckboxField
            label={t`Sell no ticket to this band`}
            hint={t`The shop shows the message instead, and no order is taken for the band. A band a ticket type still allows cannot be blocked.`}
            checked={bands[band].blocked}
            disabled={!canWrite}
            onChange={(blocked) => change(band, { blocked })}
          />
        </FieldSet>
      ))}
      {canWrite && (
        <div>
          <Button type="submit" disabled={update.isPending}>
            <Trans>Save the age bands</Trans>
          </Button>
        </div>
      )}
    </form>
  )
}

const draftOf = (setting: AgeBandSetting | undefined): BandDraft =>
  setting ? { blocked: setting.blocked, message: setting.message ?? '' } : NO_BAND

/** The custom fields as a table in the order the checkout asks them, a row a field. */
function CustomFields({
  fields,
  canWrite,
  base,
}: {
  fields: CustomField[]
  canWrite: boolean
  /** The address the pages of the fields stand under. */
  base: string
}) {
  return (
    <>
      {fields.length === 0 ? (
        <p className="text-sm">
          <Trans>The edition has no custom fields yet.</Trans>
        </p>
      ) : (
        <Table>
          <caption className="sr-only">
            <Trans>Custom fields in their order</Trans>
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                <Trans context="a custom field">Question</Trans>
              </TableHead>
              <TableHead scope="col">
                <Trans context="a custom field">Answer</Trans>
              </TableHead>
              {canWrite && (
                <TableHead scope="col">
                  <Trans>Actions</Trans>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map((field, index) => (
              <CustomFieldRow
                key={field.id}
                field={field}
                // The page of a field is where it is changed: a reader has none to open.
                to={canWrite ? `${base}/${field.id}` : undefined}
                last={index === fields.length - 1}
              />
            ))}
          </TableBody>
        </Table>
      )}
      {canWrite && (
        <div>
          <Link to={`${base}/new`} className={buttonVariants({ variant: 'outline' })}>
            <PlusIcon data-icon="inline-start" />
            <Trans>New custom field</Trans>
          </Link>
        </div>
      )}
    </>
  )
}

/** One custom field in the table: what it asks, whether it must be answered, its place and hiding. */
function CustomFieldRow({
  field,
  to,
  last,
}: {
  field: CustomField
  to: string | undefined
  last: boolean
}) {
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const params = { editionId: field.editionId, fieldId: field.id }
  const update = useMutation({
    ...updateCustomFieldOptions(api),
    meta: { success: msg`The custom field is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogKey(api) }),
  })

  return (
    <LinkRow to={to}>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          {to ? <RowLink to={to}>{field.label}</RowLink> : <span>{field.label}</span>}
          {field.hidden && (
            <Badge variant="outline">
              <Trans context="a custom field">Hidden from the shop</Trans>
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell>
        {field.isRequired ? (
          <Trans context="a custom field">Required</Trans>
        ) : (
          <Trans context="a custom field">Optional</Trans>
        )}
      </TableCell>
      {to && (
        <TableCell>
          <div className="flex flex-wrap gap-2">
            <ListActions
              position={field.position}
              last={last}
              hidden={field.hidden}
              pending={update.isPending}
              onMove={(position) => update.mutate({ params, body: { position } })}
              onHide={(hidden) => update.mutate({ params, body: { hidden } })}
            />
          </div>
        </TableCell>
      )}
    </LinkRow>
  )
}
