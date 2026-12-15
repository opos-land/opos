import { msg } from '@lingui/core/macro'
import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { type EditionShop, SHOP_CONDITIONS } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link, useParams } from 'react-router'
import { changedFrom } from '../../../shared/lib/changes'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  ErrorMessage,
  FieldSet,
  FormField,
  Input,
  IrreversibleAction,
  FormSkeleton,
  Loading,
  PageSkeleton,
  NoPermissionView,
  PageHeader,
  PortalLink,
  Section,
  Textarea,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { LinkPreviewEditor } from '../../link-previews'
import { atLeast, useCurrentTenant, useTenantTime } from '../../tenants'
import {
  closeShopOptions,
  editionShopOptions,
  endTestingOptions,
  openShopOptions,
  ordersKey,
  shopKey,
  startTestingOptions,
  updateEditionShopOptions,
  verificationLinkOptions,
} from '../api/shop'
import { VerificationLinkSection } from '../components/verification-link-section'
import { CONDITION_LABELS, missingConditions } from '../model/documents'

/**
 * The shop of an edition (`/editions/:editionSlug/shop`): whether it is open, what opening asks
 * for, each condition as met or missing, its verification link, its test mode, the message of a shop with nothing on
 * sale, the reminder before the edition, the preview of its link and, last, where its payment
 * provider is set. Reading needs
 * tickets>=read in the edition, changing tickets=write. Of the convention's provider account and seller's
 * details it shows a yes or a no, and leads to them only who holds the shop permission.
 */
export function EditionShopPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`Shop`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).tickets : 'none'
  const shop = useQuery({
    ...editionShopOptions(api, edition?.id ?? ''),
    enabled: atLeast(level, 'read'),
  })

  if (isPending) {
    return (
      <PageSkeleton title={<Trans>Shop</Trans>} description>
        <Section title={<Trans>Opening</Trans>}>
          <FormSkeleton fields={3} />
        </Section>
      </PageSkeleton>
    )
  }
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !atLeast(level, 'read')) return <NoPermissionView />

  const canWrite = atLeast(level, 'write')
  return (
    <>
      <PageHeader title={<Trans>Shop</Trans>} description={edition.name} />
      {shop.isPending ? (
        <Loading>
          <Section title={<Trans>Opening</Trans>}>
            <FormSkeleton fields={3} />
          </Section>
        </Loading>
      ) : shop.isError ? (
        <ErrorMessage error={shop.error} />
      ) : (
        <>
          <Opening
            shop={shop.data}
            editionId={edition.id}
            editionSlug={edition.slug}
            canWrite={canWrite}
          />
          <VerificationLinkSection
            editionId={edition.id}
            shopOpen={shop.data.open}
            canWrite={canWrite}
          />
          <TestMode shop={shop.data} editionId={edition.id} canWrite={canWrite} />
          {/* What the edition holds by now fills each form anew. */}
          <ClosedMessage
            key={`message ${shop.data.salesClosedMessage ?? ''}`}
            shop={shop.data}
            editionId={edition.id}
            canWrite={canWrite}
          />
          <Reminder
            key={JSON.stringify([shop.data.reminderDaysBefore, shop.data.openingHours])}
            shop={shop.data}
            editionId={edition.id}
            canWrite={canWrite}
          />
          <Section title={<Trans>Link preview</Trans>}>
            <p className="max-w-xl">
              <Trans>
                What a link to the shop shows where it is shared, in messaging apps and social
                networks, once the edition is published. Without a description or a picture of its
                own, it shows those of the edition’s page.
              </Trans>
            </p>
            <LinkPreviewEditor page="shop" edition={edition} canWrite={canWrite} />
          </Section>
          <PaymentProvider shop={shop.data} />
        </>
      )}
    </>
  )
}

/**
 * The payment provider of the shop, which the edition takes from its convention: whether the
 * convention's account is connected, and that it is set in the convention's shop settings, where
 * a member who reads the shop is led.
 */
function PaymentProvider({ shop }: { shop: EditionShop }) {
  const { tenant, access } = useCurrentTenant()
  return (
    <Section title={<Trans>Payment provider</Trans>}>
      <p className="text-sm">
        {shop.conditions['provider-account'] ? (
          <Trans>The convention’s payment provider account is connected.</Trans>
        ) : (
          <Trans>The convention has no payment provider account connected yet.</Trans>
        )}
      </p>
      <p className="text-muted-foreground max-w-2xl text-sm">
        <Trans>Every edition of the convention shares the same payment provider.</Trans>
      </p>
      {atLeast(access.shop, 'read') ? (
        <p className="text-sm">
          <Link to={`/${tenant.slug}/settings/shop`} className="text-primary underline">
            <Trans>Payment provider settings</Trans>
          </Link>
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          <Trans>An organizer who holds the shop permission sets it.</Trans>
        </p>
      )}
    </Section>
  )
}

/** Whether the shop is open, the conditions of opening, and the buttons that open and close it. */
function Opening({
  shop,
  editionId,
  editionSlug,
  canWrite,
}: {
  shop: EditionShop
  editionId: string
  editionSlug: string
  canWrite: boolean
}) {
  const { i18n } = useLingui()
  const { tenant, access, api } = useCurrentTenant()
  const time = useTenantTime()
  const queryClient = useQueryClient()
  const listId = useId()
  const set = (saved: EditionShop) =>
    queryClient.setQueryData(editionShopOptions(api, editionId).queryKey, saved)
  const open = useMutation({
    ...openShopOptions(api),
    meta: { success: msg`The shop is open.` },
    onSuccess: async (saved) => {
      set(saved)
      // Opening ended the shop's verification link, which a status read before still says opens.
      void queryClient.invalidateQueries({
        queryKey: verificationLinkOptions(api, editionId).queryKey,
      })
      // Opening ended the test, whose orders went.
      if (shop.testing) await queryClient.invalidateQueries({ queryKey: ordersKey(api) })
    },
    // A refusal names what is missing: the conditions are read again, as they stand now.
    onError: () => queryClient.invalidateQueries({ queryKey: shopKey(api) }),
  })
  const close = useMutation({
    ...closeShopOptions(api),
    meta: { success: msg`The shop is closed.` },
    onSuccess: set,
  })
  const refused = open.isError ? missingConditions(open.error) : []
  const openedAt = shop.openedAt ? time.format(shop.openedAt) : ''

  return (
    <Section title={<Trans>Opening</Trans>}>
      <p className="text-sm">
        {shop.open ? (
          <Trans>
            The shop has been open since {openedAt}. Buyers reach it while the edition is published.
          </Trans>
        ) : shop.testing ? (
          <Trans>The shop is in test mode: only the organizers order in it.</Trans>
        ) : (
          <Trans>The shop is closed: nothing can be ordered.</Trans>
        )}
      </p>
      <PortalLink
        path={`/${tenant.slug}/${editionSlug}/shop`}
        hint={
          shop.testing ? (
            <Trans>
              In test mode, the organizers order in the portal, each order a test order.
            </Trans>
          ) : (
            !shop.open && (
              <Trans>Before the shop opens, only the organizers see its offer in the portal.</Trans>
            )
          )
        }
      >
        <Trans>View the shop in the portal</Trans>
      </PortalLink>
      {refused.length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>
            <Trans>The shop was not opened. These conditions are not met yet:</Trans>
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5">
              {refused.map((condition) => (
                <li key={condition}>{i18n._(CONDITION_LABELS[condition])}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <h3 id={listId} className="text-sm font-medium">
        <Trans>What opening the shop needs</Trans>
      </h3>
      <ul aria-labelledby={listId} className="flex max-w-2xl flex-col gap-2 text-sm">
        {SHOP_CONDITIONS.map((condition) => (
          <li key={condition} className="flex items-center justify-between gap-4">
            <span>{i18n._(CONDITION_LABELS[condition])}</span>
            {shop.conditions[condition] ? (
              <Badge variant="secondary">
                <Trans>Met</Trans>
              </Badge>
            ) : (
              <Badge variant="destructive">
                <Trans>Missing</Trans>
              </Badge>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground max-w-2xl text-sm">
        <Trans>
          The documents are published in{' '}
          <Link
            to={`/${tenant.slug}/editions/${editionSlug}/documents`}
            className="text-primary underline"
          >
            Documents and consents
          </Link>
          . The payment provider account and the seller’s details belong to the whole convention.
        </Trans>{' '}
        {atLeast(access.shop, 'read') && (
          <Link to={`/${tenant.slug}/settings/shop`} className="text-primary underline">
            <Trans>Shop settings of the convention</Trans>
          </Link>
        )}
      </p>
      {canWrite && (
        <div>
          {shop.open ? (
            <Button
              variant="outline"
              disabled={close.isPending}
              onClick={() => close.mutate({ params: { editionId } })}
            >
              <Trans>Close the shop</Trans>
            </Button>
          ) : shop.testing && shop.testOrders > 0 ? (
            // Opening ends the test, whose orders go (docs/specs/0023-test-a-shop-with-a-test-account.md, S2).
            <IrreversibleAction
              label={<Trans>Open the shop</Trans>}
              title={
                <Plural
                  value={shop.testOrders}
                  one="Open the shop and delete # test order?"
                  other="Open the shop and delete # test orders?"
                />
              }
              action={<Trans>Open the shop</Trans>}
              onConfirm={() => open.mutateAsync({ params: { editionId } })}
            >
              <TestOrdersGo />
            </IrreversibleAction>
          ) : (
            <Button
              disabled={open.isPending}
              onClick={() => open.mutate({ params: { editionId } })}
            >
              <Trans>Open the shop</Trans>
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}

/** What goes with the test orders when a test ends, by itself or by opening the shop. */
function TestOrdersGo() {
  return (
    <Trans>
      The test ends, and its test orders go with what they hold: their tickets, their payments and
      their emails. The places, the stock and the uses of discount codes they hold are freed.
    </Trans>
  )
}

/**
 * The shop's test mode (docs/specs/0023-test-a-shop-with-a-test-account.md, S1-S4): whether it
 * is in it and since when, how many test orders it holds, and the buttons that start and end
 * it. A test starts in a shop that is not open, once the convention's test account is ready.
 */
function TestMode({
  shop,
  editionId,
  canWrite,
}: {
  shop: EditionShop
  editionId: string
  canWrite: boolean
}) {
  const { tenant, access, api } = useCurrentTenant()
  const time = useTenantTime()
  const queryClient = useQueryClient()
  const set = (saved: EditionShop) =>
    queryClient.setQueryData(editionShopOptions(api, editionId).queryKey, saved)
  const start = useMutation({
    ...startTestingOptions(api),
    meta: { success: msg`The test has started.` },
    onSuccess: set,
    // A refusal says what keeps the test from starting: the shop is read again, as it stands now.
    onError: () => queryClient.invalidateQueries({ queryKey: shopKey(api) }),
  })
  const end = useMutation({
    ...endTestingOptions(api),
    meta: { success: msg`The test has ended.` },
    onSuccess: async (saved) => {
      set(saved)
      // Its test orders went.
      await queryClient.invalidateQueries({ queryKey: ordersKey(api) })
    },
  })
  const since = shop.testingSince ? time.format(shop.testingSince) : ''

  return (
    <Section title={<Trans>Test mode</Trans>}>
      <p className="max-w-2xl text-sm">
        <Trans>
          In test mode, the organizers who read the tickets order in the shop in the portal as
          buyers will, and pay through the convention’s test account, which takes no money. Each
          such order is a test order: it admits nobody, and it goes when the test ends. Buyers see
          the shop closed.
        </Trans>
      </p>
      <p className="text-sm">
        {shop.open ? (
          <Trans>The shop is open. Close the shop to test it.</Trans>
        ) : shop.testing ? (
          <>
            <Trans>The shop has been in test mode since {since}.</Trans>{' '}
            <Plural
              value={shop.testOrders}
              _0="It holds no test order yet."
              one="It holds # test order."
              other="It holds # test orders."
            />
          </>
        ) : (
          <Trans>The shop is not in test mode.</Trans>
        )}
      </p>
      {!shop.open && !shop.testing && !shop.testAccountReady && (
        <p className="text-sm">
          <Trans>
            The convention’s test account is not ready to sell yet: a test starts once it is.
          </Trans>{' '}
          {atLeast(access.shop, 'read') && (
            <Link to={`/${tenant.slug}/settings/shop`} className="text-primary underline">
              <Trans>Shop settings of the convention</Trans>
            </Link>
          )}
        </p>
      )}
      {canWrite && !shop.open && (
        <div>
          {!shop.testing ? (
            <Button
              variant="outline"
              disabled={!shop.testAccountReady || start.isPending}
              onClick={() => start.mutate({ params: { editionId } })}
            >
              <Trans>Start a test</Trans>
            </Button>
          ) : shop.testOrders > 0 ? (
            <IrreversibleAction
              label={<Trans>End the test</Trans>}
              title={
                <Plural
                  value={shop.testOrders}
                  one="End the test and delete # test order?"
                  other="End the test and delete # test orders?"
                />
              }
              action={<Trans>End the test</Trans>}
              onConfirm={() => end.mutateAsync({ params: { editionId } })}
            >
              <TestOrdersGo />
            </IrreversibleAction>
          ) : (
            // A test with no order ends with nothing to ask: another starts here.
            <Button
              variant="outline"
              disabled={end.isPending}
              onClick={() => end.mutate({ params: { editionId } })}
            >
              <Trans>End the test</Trans>
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}

/** What the shop shows in place of products while it is closed or nothing is on sale. */
function ClosedMessage({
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
  const [value, setValue] = useState(shop.salesClosedMessage ?? '')
  const update = useMutation({
    ...updateEditionShopOptions(api),
    meta: { success: msg`The message is saved.` },
    onSuccess: (saved) =>
      queryClient.setQueryData(editionShopOptions(api, editionId).queryKey, saved),
  })

  return (
    <Section title={<Trans>While nothing is on sale</Trans>}>
      <form
        noValidate
        className="flex max-w-lg flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          update.mutate({
            params: { editionId },
            body: { salesClosedMessage: value.trim() || null },
          })
        }}
      >
        <FieldSet disabled={!canWrite}>
          <FormField
            label={t`Message of a closed shop`}
            hint={t`Shown in place of products while the shop is closed or nothing is on sale, up to 1000 characters. Leave it empty for the shop’s own short notice.`}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                maxLength={1000}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </FormField>
        </FieldSet>
        {canWrite && (
          <div>
            <Button type="submit" disabled={update.isPending}>
              <Trans>Save the message</Trans>
            </Button>
          </div>
        )}
      </form>
    </Section>
  )
}

/**
 * The reminder a buyer gets before the edition (docs/specs/0011-pre-edition-reminder.md): how
 * many days before the first day it goes out, and the opening hours it tells, with the day it
 * will go out and, once it did, when.
 */
function Reminder({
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
  const time = useTenantTime()
  const queryClient = useQueryClient()
  const [days, setDays] = useState(
    shop.reminderDaysBefore === null ? '' : String(shop.reminderDaysBefore),
  )
  const [hours, setHours] = useState(shop.openingHours ?? '')
  const [invalid, setInvalid] = useState(false)
  const update = useMutation({
    ...updateEditionShopOptions(api),
    meta: { success: msg`The reminder is saved.` },
    onSuccess: (saved) =>
      queryClient.setQueryData(editionShopOptions(api, editionId).queryKey, saved),
  })
  const due = shop.reminderDueAt ? time.format(shop.reminderDueAt) : null
  const sent = shop.reminderSentAt ? time.format(shop.reminderSentAt) : null

  const save = () => {
    const typed = days.trim()
    const reminderDaysBefore = typed === '' ? null : /^\d{1,2}$/.test(typed) ? Number(typed) : NaN
    const wrong =
      reminderDaysBefore !== null && !(reminderDaysBefore >= 1 && reminderDaysBefore <= 60)
    setInvalid(wrong)
    if (wrong) return
    update.mutate({
      params: { editionId },
      // Only what was changed here: the rest stays as someone else may have set it meanwhile.
      body: changedFrom(shop, { reminderDaysBefore, openingHours: hours.trim() || null }),
    })
  }

  return (
    <Section title={<Trans>Reminder before the edition</Trans>}>
      <p className="max-w-2xl text-sm">
        <Trans>
          A few days before the edition every buyer gets one email with the QR code, the opening
          hours and where to pick up merchandise. It goes out at 9:00 in the convention’s time zone.
        </Trans>
      </p>
      <p className="text-sm">
        {sent ? (
          <Trans>
            The reminder went out on {sent}. It goes out once: a change now sends nothing again.
          </Trans>
        ) : due ? (
          <Trans>The reminder will go out on {due}.</Trans>
        ) : (
          <Trans>No reminder is sent while no number of days is set.</Trans>
        )}
      </p>
      <form
        noValidate
        className="flex max-w-lg flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <FieldSet disabled={!canWrite}>
          <FormField
            label={t`Days before the edition`}
            hint={t`How many days before the first day of the edition the reminder goes out, from 1 to 60. Leave it empty to send none.`}
            error={invalid && t`Enter a whole number from 1 to 60, or leave it empty.`}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                value={days}
                onChange={(event) => setDays(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            label={t`Opening hours`}
            hint={t`When the edition is open, as the reminder tells it. Up to 1000 characters.`}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                maxLength={1000}
                value={hours}
                onChange={(event) => setHours(event.target.value)}
              />
            )}
          </FormField>
        </FieldSet>
        {canWrite && (
          <div>
            <Button type="submit" disabled={update.isPending}>
              <Trans>Save the reminder</Trans>
            </Button>
          </div>
        )}
      </form>
    </Section>
  )
}
