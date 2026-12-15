import { Controller, Inject } from '@nestjs/common'
import { AGE_BANDS, contract, type EditionShop, type UpdateEditionShop } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { AgeBandSettingsRepository } from '../catalog/age-band-settings.repository'
import { TicketTypesRepository } from '../catalog/ticket-types.repository'
import { inOrder } from '../../common/database/in-order'
import { ENV, type Env } from '../../config/env'
import { hashOf, secretToken } from '../checkout/codes'
import { reminderWindow } from '../reminders/reminder-window'
import { type EditionShopSettings, EditionShopsRepository } from './edition-shops.repository'
import { ShopVerificationLinksRepository } from './shop-verification-links.repository'
import { missingForVerification, missingOf, ShopConditions } from './shop-conditions'
import { verificationAddress } from './verification-address'
import {
  ageBandAllowed,
  shopNotReady,
  shopOpen,
  shopVerificationLinkExists,
  shopVerificationNotReady,
  testAccountNotReady,
} from './shop.errors'

/** A verification link opens for this long from when it is issued (docs/specs/0030-shop-verification-link.md, E1). */
export const VERIFICATION_LINK_DAYS = 14

/**
 * A change as the row takes it: the ages apart, the deadline as a moment. What the edition says of
 * each age band is the rows of another table, and is no part of it.
 */
export function settingsOf(body: Omit<UpdateEditionShop, 'ageBandSettings'>): EditionShopSettings {
  const { ageBands, merchPreorderDeadline, ...rest } = body
  return {
    ...rest,
    ...(ageBands !== undefined && {
      teenFromAge: ageBands?.teenFromAge ?? null,
      adultFromAge: ageBands?.adultFromAge ?? null,
      seniorFromAge: ageBands?.seniorFromAge ?? null,
    }),
    ...(merchPreorderDeadline !== undefined && {
      merchPreorderDeadline:
        merchPreorderDeadline === null ? null : new Date(merchPreorderDeadline),
    }),
  }
}

/**
 * The shop of an edition, behind the tickets permission of the edition
 * (docs/specs/0002-shop-setup.md): whether it is open, what opening asks for and the settings of
 * the edition's catalog (docs/specs/0003-catalog.md). A tenant-level permission
 * grants none of it: an org with the shop permission alone opens no shop.
 */
@Controller()
export class EditionShopController {
  constructor(
    private readonly shops: EditionShopsRepository,
    private readonly conditions: ShopConditions,
    private readonly context: TenantContextService,
    private readonly ageBands: AgeBandSettingsRepository,
    private readonly ticketTypes: TicketTypesRepository,
    private readonly verificationLinks: ShopVerificationLinksRepository,
    @Inject(ENV) env: Pick<Env, 'PORTAL_URL'>,
  ) {
    this.portalUrl = env.PORTAL_URL
  }

  private readonly portalUrl: string

  /**
   * No ticket type allows a blocked band, hidden ones included
   * (docs/specs/0026-age-band-messages-and-blocks.md, A5; docs/ARCHITECTURE.md, Invariants):
   * blocking one some allow is refused, naming them. A ticket type is changed under the tenant's
   * write lock too, so none is changed between this check and the commit.
   */
  private async checkBlocks(editionId: string, settings: UpdateEditionShop['ageBandSettings']) {
    for (const band of AGE_BANDS) {
      if (!settings?.[band]?.blocked) continue
      const allowing = await this.ticketTypes.allowing(editionId, band)
      if (allowing.length > 0) throw ageBandAllowed(band, allowing)
    }
  }

  /** When the reminder goes out: 9:00 on its day in the convention's time zone; null for none. */
  private async reminderDueAt(editionId: string, daysBefore: number | null) {
    const startsAt = daysBefore === null ? undefined : await this.shops.startsAt(editionId)
    if (daysBefore === null || !startsAt) return null
    return reminderWindow(startsAt, daysBefore, this.context.tenant().timezone).from.toISOString()
  }

  private async shown(editionId: string): Promise<EditionShop> {
    const shop = await this.shops.find(editionId)
    return {
      open: shop.openedAt !== null,
      openedAt: shop.openedAt?.toISOString() ?? null,
      testing: shop.testingSince !== null,
      testingSince: shop.testingSince?.toISOString() ?? null,
      testAccountReady: await this.conditions.testAccountReady(),
      testOrders: await this.shops.testOrders(editionId),
      ageBands:
        shop.teenFromAge === null || shop.adultFromAge === null
          ? null
          : {
              teenFromAge: shop.teenFromAge,
              adultFromAge: shop.adultFromAge,
              seniorFromAge: shop.seniorFromAge,
            },
      ageBandSettings: await this.ageBands.of(editionId),
      guardianConsentFormUrl: shop.guardianConsentFormUrl,
      merchPreorderDeadline: shop.merchPreorderDeadline?.toISOString() ?? null,
      merchOnlyEnabled: shop.merchOnlyEnabled,
      salesClosedMessage: shop.salesClosedMessage,
      pickupInformation: shop.pickupInformation,
      openingHours: shop.openingHours,
      reminderDaysBefore: shop.reminderDaysBefore,
      reminderDueAt: await this.reminderDueAt(editionId, shop.reminderDaysBefore),
      reminderSentAt: shop.reminderSentAt?.toISOString() ?? null,
      conditions: await this.conditions.of(editionId),
    }
  }

  @Implement(contract.shop.edition.get)
  @RequireEdition('tickets', 'read')
  get() {
    return implement(contract.shop.edition.get).handler(({ input }) =>
      this.shown(input.params.editionId),
    )
  }

  @Implement(contract.shop.edition.update)
  @RequireEdition('tickets', 'write')
  update() {
    return implement(contract.shop.edition.update).handler(async ({ input }) => {
      const { editionId } = input.params
      const { ageBandSettings = {}, ...settings } = input.body
      await this.checkBlocks(editionId, ageBandSettings)
      await this.shops.set(editionId, settingsOf(settings))
      await this.ageBands.set(editionId, ageBandSettings)
      return this.shown(editionId)
    })
  }

  /**
   * The conditions are read under the tenant's write lock, which every write that could take one
   * away waits for: nothing they rest on changes between this check and the commit.
   */
  @Implement(contract.shop.edition.open)
  @RequireEdition('tickets', 'write')
  open() {
    return implement(contract.shop.edition.open).handler(async ({ input }) => {
      const { editionId } = input.params
      const missing = missingOf(await this.conditions.of(editionId))
      if (missing.length > 0) throw shopNotReady(missing)
      // Opening ends a test, with its test orders (docs/specs/0023-test-a-shop-with-a-test-account.md, S2).
      await this.shops.endTesting(editionId)
      await this.shops.open(editionId)
      // The shop's verification link ends when it opens (docs/specs/0030-shop-verification-link.md, E2).
      await this.verificationLinks.end(editionId)
      return this.shown(editionId)
    })
  }

  /**
   * A test starts in a shop that is not open, once the convention's test account is ready to
   * sell; it needs nothing else of what opening needs (S1). Read under the tenant's write lock, as
   * opening is.
   */
  @Implement(contract.shop.edition.startTesting)
  @RequireEdition('tickets', 'write')
  startTesting() {
    return implement(contract.shop.edition.startTesting).handler(async ({ input }) => {
      const { editionId } = input.params
      if ((await this.shops.find(editionId)).openedAt !== null) throw shopOpen()
      if (!(await this.conditions.testAccountReady())) throw testAccountNotReady()
      await this.shops.startTesting(editionId)
      return this.shown(editionId)
    })
  }

  /** Ending a test deletes its test orders with what they hold (S2). */
  @Implement(contract.shop.edition.endTesting)
  @RequireEdition('tickets', 'write')
  endTesting() {
    return implement(contract.shop.edition.endTesting).handler(async ({ input }) => {
      await this.shops.endTesting(input.params.editionId)
      return this.shown(input.params.editionId)
    })
  }

  /**
   * Closing stops new orders alone; what the shop holds stays as it is. A link that an opening
   * left alive, by a writer that did not end it, ends here, so that closing brings none back.
   */
  @Implement(contract.shop.edition.close)
  @RequireEdition('tickets', 'write')
  close() {
    return implement(contract.shop.edition.close).handler(async ({ input }) => {
      const { editionId } = input.params
      const wasOpen = (await this.shops.find(editionId)).openedAt !== null
      await this.shops.close(editionId)
      if (wasOpen) await this.verificationLinks.end(editionId)
      return this.shown(editionId)
    })
  }

  /** Whether the shop has a link that opens and until when, and what issuing one asks for (I1). */
  @Implement(contract.shop.edition.verificationLink)
  @RequireEdition('tickets', 'read')
  verificationLink() {
    return implement(contract.shop.edition.verificationLink).handler(async ({ input }) => {
      const { editionId } = input.params
      const [link, conditions] = await inOrder(
        this.verificationLinks.current(editionId, new Date()),
        this.conditions.ofVerification(editionId),
      )
      return {
        opens: link !== undefined,
        expiresAt: link?.expiresAt.toISOString() ?? null,
        conditions,
      }
    })
  }

  /**
   * A link is issued for a shop that is not open, once what it asks is there, and ends the one
   * before it (I2, I3): a first issue is refused while one opens, so that ending a link is always
   * asked for. Its address is answered this once: only the hash of its token is kept, and it is
   * made before the link before it ends. The conditions and the link are read under the tenant's
   * write lock, as opening reads its own.
   */
  @Implement(contract.shop.edition.issueVerificationLink)
  @RequireEdition('tickets', 'write')
  issueVerificationLink() {
    return implement(contract.shop.edition.issueVerificationLink).handler(async ({ input }) => {
      const { editionId } = input.params
      if ((await this.shops.find(editionId)).openedAt !== null) throw shopOpen()
      const missing = missingForVerification(await this.conditions.ofVerification(editionId))
      if (missing.length > 0) throw shopVerificationNotReady(missing)
      if (!input.body.replace && (await this.verificationLinks.current(editionId, new Date()))) {
        throw shopVerificationLinkExists()
      }
      const token = secretToken()
      // Made first: an address that cannot be made must not end a link that works.
      const link = verificationAddress(this.portalUrl, token)
      const expiresAt = new Date(Date.now() + VERIFICATION_LINK_DAYS * 86_400_000)
      await this.verificationLinks.issue(editionId, hashOf(token), expiresAt)
      return { link, expiresAt: expiresAt.toISOString() }
    })
  }

  /** Ends the shop's link; a shop with none stays as it is. */
  @Implement(contract.shop.edition.endVerificationLink)
  @RequireEdition('tickets', 'write')
  endVerificationLink() {
    return implement(contract.shop.edition.endVerificationLink).handler(async ({ input }) => {
      await this.verificationLinks.end(input.params.editionId)
    })
  }
}
