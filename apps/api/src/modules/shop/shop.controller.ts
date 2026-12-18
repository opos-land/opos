import { Controller, Inject } from '@nestjs/common'
import {
  ACTIVATION_UNCONFIRMED,
  contract,
  type PaymentProvider,
  type ProviderAccount,
} from '@opos/contract'
import { type ProviderAccountMode } from '@opos/db'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ENV, type Env } from '../../config/env'
import { Prepares } from '../../common/decorators/prepares.decorator'
import { RequireTenant } from '../../common/decorators/require-tenant.decorator'
import { CredentialsVault, PaymentProviders } from '../payments/payment-providers'
import {
  type CheckedCredentials,
  ConnectProviderPreparation,
  ConnectTestProviderPreparation,
} from './connect-provider.preparation'
import { EditionShopsRepository } from './edition-shops.repository'
import {
  ProviderAccountRepository,
  type StoredProviderAccount,
} from './provider-account.repository'
import { isComplete, SellerRepository } from './seller.repository'
import { type Credentials } from '../payments/provider'
import {
  activationNotAsked,
  providerAccountChanged,
  credentialsRefused,
  paymentsUnderWay,
  providerNotConnected,
  providerUnavailable,
  shopOpen,
  shopTesting,
} from './shop.errors'
import { notificationAddress } from './notification-address'

/** What keeps an account in place: an open shop the real one, a shop in test mode the test one. */
const inUseBy = (mode: ProviderAccountMode) => (mode === 'live' ? shopOpen() : shopTesting())

/**
 * What belongs to the whole convention of its shop, behind the shop permission: the seller's
 * details and the convention's own payment provider account (docs/specs/0002-shop-setup.md).
 */
@Controller()
export class ShopController {
  constructor(
    private readonly sellers: SellerRepository,
    private readonly accounts: ProviderAccountRepository,
    private readonly shops: EditionShopsRepository,
    private readonly providers: PaymentProviders,
    private readonly vault: CredentialsVault,
    private readonly context: TenantContextService,
    @Inject(ENV) private readonly env: Pick<Env, 'API_EGRESS_ADDRESS' | 'API_URL'>,
  ) {}

  /** What the provider account's screen shows beside the account itself. */
  private around(mode: ProviderAccountMode) {
    const providers = this.providers.names(mode)
    return {
      providers,
      // For a provider that answers only to the addresses entered in its panel.
      callsFrom: this.env.API_EGRESS_ADDRESS ?? null,
      // For a provider that sends every notification of an account to the one address entered
      // in its dashboard (docs/specs/0032-stripe.md, A1).
      notificationAddresses: Object.fromEntries(
        providers
          .filter((provider) => this.providers.notifiesPerAccount(provider))
          .map((provider) => [provider, notificationAddress(this.env.API_URL, provider)]),
      ),
    }
  }

  @Implement(contract.shop.seller.get)
  @RequireTenant('shop', 'read')
  seller() {
    return implement(contract.shop.seller.get).handler(() => this.sellers.get())
  }

  /** The details cannot be made incomplete while a shop of the convention is open. */
  @Implement(contract.shop.seller.put)
  @RequireTenant('shop', 'write')
  putSeller() {
    return implement(contract.shop.seller.put).handler(async ({ input }) => {
      if (!isComplete(input.body) && (await this.shops.anyOpen())) throw shopOpen()
      return this.sellers.put(input.body)
    })
  }

  @Implement(contract.shop.providerAccount.get)
  @RequireTenant('shop', 'read')
  providerAccount() {
    return implement(contract.shop.providerAccount.get).handler(() => this.state('live'))
  }

  @Implement(contract.shop.providerAccount.put)
  @RequireTenant('shop', 'write')
  @Prepares(ConnectProviderPreparation)
  connectProviderAccount() {
    return implement(contract.shop.providerAccount.put).handler(() => this.connect('live'))
  }

  /**
   * Disconnecting removes the credentials. It is refused while a shop of the convention is open,
   * and while an order awaits payment: its payment is confirmed with them.
   */
  @Implement(contract.shop.providerAccount.remove)
  @RequireTenant('shop', 'write')
  disconnectProviderAccount() {
    return implement(contract.shop.providerAccount.remove).handler(() => this.disconnect('live'))
  }

  /**
   * The org's word that the provider verified the shop and activated the account, for a provider
   * whose module asks it; taking it back is refused while a shop is open, as any write that would
   * take a condition of opening from an open shop is
   * (docs/specs/0031-confirm-a-provider-accounts-activation.md, A2 and A4).
   */
  @Implement(contract.shop.providerAccount.confirmActivation)
  @RequireTenant('shop', 'write')
  confirmProviderActivation() {
    return implement(contract.shop.providerAccount.confirmActivation).handler(async ({ input }) => {
      const account = await this.accounts.find('live')
      if (!account) throw providerNotConnected()
      // The org confirms the account it saw: one connected since is another account.
      if (account.version !== input.body.version) {
        throw providerAccountChanged()
      }
      if (!this.needsActivation(account, 'live')) throw activationNotAsked()
      let confirmedAt: Date | null = null
      if (input.body.confirmed) {
        // Given again, it stays as it was first given.
        confirmedAt = account.activationConfirmedAt ?? new Date()
      } else if (await this.shops.anyOpen()) {
        throw shopOpen()
      }
      const confirmed = await this.accounts.confirmActivation(confirmedAt)
      return { account: this.shown(confirmed ?? account, 'live'), ...this.around('live') }
    })
  }

  /** The test account (docs/specs/0023-test-a-shop-with-a-test-account.md, T1-T5). */
  @Implement(contract.shop.testProviderAccount.get)
  @RequireTenant('shop', 'read')
  testProviderAccount() {
    return implement(contract.shop.testProviderAccount.get).handler(() => this.state('test'))
  }

  @Implement(contract.shop.testProviderAccount.put)
  @RequireTenant('shop', 'write')
  @Prepares(ConnectTestProviderPreparation)
  connectTestProviderAccount() {
    return implement(contract.shop.testProviderAccount.put).handler(() => this.connect('test'))
  }

  /** Refused while a shop of the convention is in test mode, and while a test order awaits payment. */
  @Implement(contract.shop.testProviderAccount.remove)
  @RequireTenant('shop', 'write')
  disconnectTestProviderAccount() {
    return implement(contract.shop.testProviderAccount.remove).handler(() =>
      this.disconnect('test'),
    )
  }

  private async state(mode: ProviderAccountMode) {
    const account = await this.accounts.find(mode)
    return { account: account ? this.shown(account, mode) : null, ...this.around(mode) }
  }

  /**
   * The credentials were checked with the provider before this transaction: refused ones and a
   * provider out of reach store nothing, and the account the convention had stays. Accepted ones
   * take the place of the stored, sealed for their mode.
   */
  private async connect(mode: ProviderAccountMode) {
    const { provider, credentials, answer, stored } = this.context.prepared<CheckedCredentials>()
    // Whatever the provider said of the new credentials, the stored ones stay while a payment
    // that started with them is under way, unless they were found to give way. That was found
    // before this transaction, of the credentials stored then: others stored since stay.
    if (await this.accounts.paymentsUnderWay(undefined, mode)) {
      const current = await this.accounts.find(mode)
      if (!stored?.givesWay || stored.credentials !== current?.credentials) {
        throw paymentsUnderWay()
      }
    }
    if (answer.outcome === 'refused') throw credentialsRefused(answer.reason)
    if (answer.outcome === 'unavailable') throw providerUnavailable(answer.reason)
    // An open shop keeps a ready real account, and a shop in test mode a ready test account:
    // credentials that leave it not ready wait for the shop to close, as disconnecting does.
    const tenantId = this.context.tenant().id
    const current = await this.accounts.find(mode)
    const activationConfirmedAt = this.activationOf(provider, credentials, mode, current)
    // The confirmation is part of being ready: credentials of another account that needs it
    // leave the account not ready until it is given.
    const ready = answer.outcome === 'ready' && activationConfirmedAt !== null
    if (!ready && (await this.inUse(mode))) throw inUseBy(mode)
    const account = await this.accounts.replace(
      {
        provider,
        credentials: this.vault.seal({ tenantId, provider, mode }, credentials),
        readyAt: answer.outcome === 'ready' ? new Date() : null,
        activationConfirmedAt,
      },
      mode,
    )
    return { account: this.shown(account, mode), ...this.around(mode) }
  }

  /**
   * When the activation of the account these credentials make counts as confirmed: now for one
   * that needs no confirmation, the confirmation of the account it replaces when that is the same
   * account at the provider, and none otherwise (docs/specs/0031-confirm-a-provider-accounts-activation.md, A5).
   */
  private activationOf(
    provider: PaymentProvider,
    credentials: Credentials,
    mode: ProviderAccountMode,
    current: StoredProviderAccount | undefined,
  ): Date | null {
    if (!this.providers.needsActivation(provider, credentials, mode)) return new Date()
    if (current?.provider !== provider || !current.activationConfirmedAt) return null
    try {
      const sealedFor = { tenantId: this.context.tenant().id, provider, mode }
      const stored = this.vault.open(sealedFor, current.credentials)
      return this.providers.sameAccount(provider, stored, credentials)
        ? current.activationConfirmedAt
        : null
    } catch {
      // Credentials nothing opens name no account that could be the same.
      return null
    }
  }

  /** Whether the stored account needs the confirmation; an account that cannot be opened asks none. */
  private needsActivation(account: StoredProviderAccount, mode: ProviderAccountMode): boolean {
    try {
      const sealedFor = { tenantId: this.context.tenant().id, provider: account.provider, mode }
      return this.providers.needsActivation(
        account.provider,
        this.vault.open(sealedFor, account.credentials),
        mode,
      )
    } catch {
      return false
    }
  }

  private async disconnect(mode: ProviderAccountMode) {
    if (await this.inUse(mode)) throw inUseBy(mode)
    if (await this.accounts.paymentsUnderWay(undefined, mode)) throw paymentsUnderWay()
    await this.accounts.remove(mode)
  }

  /** Whether a shop of the convention sells through the account: open for the real, testing for the test one. */
  private inUse(mode: ProviderAccountMode) {
    return mode === 'live' ? this.shops.anyOpen() : this.shops.anyTesting()
  }

  /**
   * The account as the panel shows it: never its credentials, opened here only to ask what they
   * miss. Credentials this API can no longer open, as after its key was replaced, leave the
   * account not ready until its convention gives them again.
   */
  private shown(account: StoredProviderAccount, mode: ProviderAccountMode): ProviderAccount {
    let missing: string[]
    let activationNeeded = false
    try {
      const sealedFor = { tenantId: this.context.tenant().id, provider: account.provider, mode }
      const credentials = this.vault.open(sealedFor, account.credentials)
      missing = this.providers.missing(account.provider, credentials)
      activationNeeded = this.providers.needsActivation(account.provider, credentials, mode)
    } catch {
      missing = ['credentials.unreadable']
    }
    // The org's word that the provider activated the account is part of what it misses.
    if (activationNeeded && account.activationConfirmedAt === null) {
      missing = [...missing, ACTIVATION_UNCONFIRMED]
    }
    return {
      provider: account.provider,
      connectedAt: account.createdAt.toISOString(),
      version: account.version,
      ready:
        account.readyAt !== null && account.activationConfirmedAt !== null && missing.length === 0,
      missing,
      activationNeeded,
      activationConfirmedAt: account.activationConfirmedAt?.toISOString() ?? null,
    }
  }
}
