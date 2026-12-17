import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  type PaymentProvider,
  type ProviderAccount,
  type ProviderAccountState,
} from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  Badge,
  Button,
  CheckboxField,
  ErrorMessage,
  FormField,
  Input,
  IrreversibleAction,
  Loading,
  TextSkeleton,
  NativeSelect,
  NativeSelectOption,
  Section,
} from '../../../shared/ui'
import { useCurrentTenant, useTenantTime } from '../../tenants'
import {
  confirmProviderActivationOptions,
  connectProviderAccountOptions,
  connectTestProviderAccountOptions,
  disconnectProviderAccountOptions,
  disconnectTestProviderAccountOptions,
  providerAccountOptions,
  shopKey,
  testProviderAccountOptions,
} from '../api/shop'
import {
  type AccountMode,
  askedFields,
  credentialsBody,
  missingMessage,
  PROVIDERS,
} from '../model/providers'

/** The routes of each account: the real one and the test one answer alike. */
const ROUTES = {
  live: {
    read: providerAccountOptions,
    connect: connectProviderAccountOptions,
    disconnect: disconnectProviderAccountOptions,
    connected: msg`The payment provider account is connected.`,
    disconnected: msg`The payment provider account is disconnected.`,
  },
  test: {
    read: testProviderAccountOptions,
    connect: connectTestProviderAccountOptions,
    disconnect: disconnectTestProviderAccountOptions,
    connected: msg`The test account is connected.`,
    disconnected: msg`The test account is disconnected.`,
  },
}

/**
 * An account of the convention with a payment provider. The real one is the convention's own:
 * buyers pay into it, and OPOS holds no money. The test one takes no money: the organizers pay
 * their test orders through it while a shop is in test mode
 * (docs/specs/0023-test-a-shop-with-a-test-account.md). Its credentials are given here, checked
 * with the provider, stored encrypted and never shown again.
 */
export function ProviderAccountSection({
  canWrite,
  mode = 'live',
}: {
  canWrite: boolean
  mode?: AccountMode
}) {
  const { api } = useCurrentTenant()
  const state = useQuery(ROUTES[mode].read(api))

  return (
    <Section
      title={
        mode === 'live' ? <Trans>Payment provider account</Trans> : <Trans>Test account</Trans>
      }
    >
      <p className="max-w-xl text-sm">
        {mode === 'live' ? (
          <Trans>
            Buyers pay straight into the convention’s own account with a payment provider. OPOS
            holds no money.
          </Trans>
        ) : (
          <Trans>
            While a shop of the convention is in test mode, the organizers pay their test orders
            through this account. It takes no money: connect the fake provider or a Przelewy24 or
            Stripe sandbox account.
          </Trans>
        )}
      </p>
      {state.isPending ? (
        <Loading>
          <TextSkeleton />
        </Loading>
      ) : state.isError ? (
        <ErrorMessage error={state.error} />
      ) : (
        <>
          <Account state={state.data} mode={mode} />
          {mode === 'live' && state.data.account?.activationNeeded && (
            <Activation account={state.data.account} canWrite={canWrite} />
          )}
          {canWrite && <Credentials state={state.data} mode={mode} />}
        </>
      )}
    </Section>
  )
}

/** The account as it is: its provider, when it was connected and whether it is ready to sell. */
function Account({ state: { account }, mode }: { state: ProviderAccountState; mode: AccountMode }) {
  const { i18n } = useLingui()
  const time = useTenantTime()
  if (!account) {
    return (
      <p className="text-sm">
        {mode === 'live' ? (
          <Trans>No payment provider account is connected.</Trans>
        ) : (
          <Trans>No test account is connected.</Trans>
        )}
      </p>
    )
  }
  // What the provider's check of the credentials left unchecked, once the account sells.
  const readyNote = account.ready ? PROVIDERS[account.provider].readyNote : undefined
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid max-w-lg grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">
          <Trans>Provider</Trans>
        </dt>
        <dd>{i18n._(PROVIDERS[account.provider].name)}</dd>
        <dt className="text-muted-foreground">
          <Trans>Connected</Trans>
        </dt>
        <dd>{time.format(account.connectedAt)}</dd>
        <dt className="text-muted-foreground">
          <Trans>Status</Trans>
        </dt>
        <dd>
          {account.ready ? (
            <Badge>
              <Trans>Ready to sell</Trans>
            </Badge>
          ) : (
            <Badge variant="destructive">
              <Trans>Not ready to sell</Trans>
            </Badge>
          )}
        </dd>
      </dl>
      {readyNote && <p className="max-w-xl text-sm">{i18n._(readyNote)}</p>}
      {account.missing.length > 0 && (
        <ul className="list-disc pl-5 text-sm">
          {account.missing.map((code) => {
            const message = missingMessage(code)
            return (
              <li key={code}>
                {message ? (
                  i18n._(message)
                ) : (
                  // A provider's module may name a condition this panel has no words for yet.
                  <Trans>
                    The provider reports a condition this panel cannot describe yet (code: {code}).
                  </Trans>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * The org's word that the provider verified the shop's address and activated the account, for a
 * provider that asks it: until it is given the account is not ready to sell. Ticking and
 * unticking it is undone on the same screen, so it asks nothing
 * (docs/specs/0031-confirm-a-provider-accounts-activation.md).
 */
function Activation({ account, canWrite }: { account: ProviderAccount; canWrite: boolean }) {
  const { t, i18n } = useLingui()
  const time = useTenantTime()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const confirm = useMutation({
    ...confirmProviderActivationOptions(api),
    meta: { success: msg`The confirmation is saved.` },
    onSuccess: async (saved) => {
      queryClient.setQueryData(providerAccountOptions(api).queryKey, saved)
      await queryClient.invalidateQueries({ queryKey: shopKey(api) })
    },
  })
  const name = i18n._(PROVIDERS[account.provider].name)
  const confirmedOn = account.activationConfirmedAt && time.format(account.activationConfirmedAt)
  return (
    <div className="max-w-xl">
      <CheckboxField
        label={t`${name} has verified this shop’s web address and activated the account`}
        hint={
          confirmedOn ? (
            <Trans>Confirmed on {confirmedOn}.</Trans>
          ) : (
            <Trans>
              {name} activates the account only after it has verified the shop. Until you confirm
              it, buyers cannot pay and no shop can open.
            </Trans>
          )
        }
        checked={account.activationConfirmedAt !== null}
        disabled={!canWrite || confirm.isPending}
        onChange={(confirmed) => confirm.mutate({ body: { confirmed, version: account.version } })}
      />
    </div>
  )
}

/** Connecting an account, giving its credentials again, and disconnecting it. */
function Credentials({
  state: { account, providers, callsFrom, notificationAddresses },
  mode,
}: {
  state: ProviderAccountState
  mode: AccountMode
}) {
  const { t, i18n } = useLingui()
  const { tenant, api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const [chosen, setChosen] = useState<PaymentProvider | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const name = tenant.name
  const routes = ROUTES[mode]

  // The shop of each edition reads whether the account is ready.
  const refresh = () => queryClient.invalidateQueries({ queryKey: shopKey(api) })
  const connect = useMutation({
    ...routes.connect(api),
    meta: { success: routes.connected },
    onSuccess: async (saved) => {
      queryClient.setQueryData(routes.read(api).queryKey, saved)
      setValues({})
      await refresh()
    },
  })
  const disconnect = useMutation({
    ...routes.disconnect(api),
    meta: { success: routes.disconnected },
    onSuccess: refresh,
  })

  if (providers.length === 0) {
    return (
      <p className="text-sm">
        <Trans>No payment provider can be connected in this environment yet.</Trans>
      </p>
    )
  }
  const provider =
    chosen && providers.includes(chosen)
      ? chosen
      : account && providers.includes(account.provider)
        ? account.provider
        : providers[0]!
  const body = credentialsBody(provider, values, mode)
  // For a provider that sends every notification of an account to one address.
  const notifiedAt = notificationAddresses[provider]

  return (
    <div className="flex max-w-lg flex-col gap-4">
      {providers.length > 1 && (
        <FormField label={t`Provider`}>
          {(control) => (
            <NativeSelect
              {...control}
              value={provider}
              onChange={(event) => {
                setChosen(event.target.value as PaymentProvider)
                setValues({})
              }}
            >
              {providers.map((option) => (
                <NativeSelectOption key={option} value={option}>
                  {i18n._(PROVIDERS[option].name)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
      )}
      {PROVIDERS[provider].needsAddress && (
        <p className="text-sm">
          {callsFrom ? (
            <Trans>
              This provider answers only calls from the IP addresses entered in its panel. Enter
              this one there before you connect the account: <strong>{callsFrom}</strong>
            </Trans>
          ) : (
            <Trans>
              This provider answers only calls from the IP addresses entered in its panel. Ask the
              OPOS administrators for the IP address to enter there before you connect the account.
            </Trans>
          )}
        </p>
      )}
      {notifiedAt && (
        <p className="text-sm">
          <Trans>
            This provider sends its notifications to the web address entered in its dashboard. Enter
            this one there before you connect the account:{' '}
            <strong className="break-all">{notifiedAt}</strong>
          </Trans>
        </p>
      )}
      {askedFields(provider, mode).map((field) =>
        field.kind === 'choice' ? (
          <CheckboxField
            key={field.name}
            label={i18n._(field.label)}
            hint={field.hint && i18n._(field.hint)}
            checked={values[field.name] === 'true'}
            disabled={connect.isPending}
            onChange={(ticked) =>
              setValues((held) => ({ ...held, [field.name]: ticked ? 'true' : 'false' }))
            }
          />
        ) : (
          <FormField
            key={field.name}
            label={i18n._(field.label)}
            hint={field.hint && i18n._(field.hint)}
          >
            {(control) => (
              <Input
                {...control}
                // A key is typed blind; an identifier is shown as it is typed.
                type={field.kind === 'text' ? 'text' : 'password'}
                inputMode={field.kind === 'text' ? 'numeric' : undefined}
                autoComplete="off"
                value={values[field.name] ?? ''}
                disabled={connect.isPending}
                onChange={(event) =>
                  setValues((held) => ({ ...held, [field.name]: event.target.value }))
                }
              />
            )}
          </FormField>
        ),
      )}
      <p className="text-muted-foreground text-sm">
        <Trans>
          The credentials are checked with the provider, stored encrypted and never shown again.
        </Trans>
      </p>
      <div className="flex flex-wrap gap-3">
        {account ? (
          <>
            <IrreversibleAction
              primary
              label={<Trans>Replace the credentials</Trans>}
              title={
                mode === 'live' ? (
                  <Trans>Replace the credentials of the payment provider account?</Trans>
                ) : (
                  <Trans>Replace the credentials of the test account?</Trans>
                )
              }
              action={<Trans>Replace the credentials</Trans>}
              disabled={!body}
              onConfirm={() => (body ? connect.mutateAsync({ body }) : Promise.resolve())}
            >
              <Trans>
                The credentials stored now go. Once the provider accepts the new ones, payments use
                them.
              </Trans>
            </IrreversibleAction>
            {mode === 'live' ? (
              <IrreversibleAction
                label={<Trans>Disconnect the account</Trans>}
                title={<Trans>Disconnect the payment provider account of {name}?</Trans>}
                action={<Trans>Disconnect the account</Trans>}
                onConfirm={() => disconnect.mutateAsync({})}
              >
                <Trans>
                  Its credentials are removed, and no shop of the convention can open until an
                  account is connected again.
                </Trans>
              </IrreversibleAction>
            ) : (
              <IrreversibleAction
                label={<Trans>Disconnect the test account</Trans>}
                title={<Trans>Disconnect the test account of {name}?</Trans>}
                action={<Trans>Disconnect the test account</Trans>}
                onConfirm={() => disconnect.mutateAsync({})}
              >
                <Trans>
                  Its credentials are removed, and no shop of the convention can start a test until
                  a test account is connected again.
                </Trans>
              </IrreversibleAction>
            )}
          </>
        ) : (
          <Button
            disabled={!body || connect.isPending}
            onClick={() => body && connect.mutate({ body })}
          >
            {mode === 'live' ? (
              <Trans>Connect the account</Trans>
            ) : (
              <Trans>Connect the test account</Trans>
            )}
          </Button>
        )}
      </div>
    </div>
  )
}
