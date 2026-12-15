import { Injectable } from '@nestjs/common'
import { type Offer, type PreviewOffer, SHOP_CURRENCY } from '@opos/contract'
import { AddOnsRepository } from '../catalog/add-ons.repository'
import { CustomFieldsRepository } from '../catalog/custom-fields.repository'
import { MerchandiseRepository } from '../catalog/merchandise.repository'
import { TicketTypesRepository } from '../catalog/ticket-types.repository'
import { PaymentProviders } from '../payments/payment-providers'
import { inOrder } from '../../common/database/in-order'
import {
  AgeBandSettingsRepository,
  NO_AGE_BAND_SETTINGS,
} from '../catalog/age-band-settings.repository'
import { ConsentsRepository } from '../shop/consents.repository'
import { DocumentsRepository } from '../shop/documents.repository'
import { DiscountsRepository } from './discounts.repository'
import {
  offeredAddOn,
  offeredItem,
  offeredTicketType,
  offerMoments,
  previewMoment,
  shownDocuments,
} from './offer'
import { OfferRepository } from './offer.repository'

/** For whom an offer is made: the shop's buyers, the desk, the orgs' preview, the holder of a verification link or the orgs' test. */
type Mode = 'shop' | 'desk' | 'preview' | 'verification' | 'test'

/**
 * The offer of an edition's shop at a moment (docs/specs/0004-checkout-and-orders.md, S1-S6): what
 * anyone may see of it, and what a cart is priced against. It reads inside the transaction of the
 * tenant its caller opened; the caller found the edition under that tenant: published for the
 * shop's offer, published or not for the desk, the preview and a test.
 */
@Injectable()
export class OfferService {
  constructor(
    private readonly offers: OfferRepository,
    private readonly ticketTypes: TicketTypesRepository,
    private readonly addOns: AddOnsRepository,
    private readonly items: MerchandiseRepository,
    private readonly customFields: CustomFieldsRepository,
    private readonly documents: DocumentsRepository,
    private readonly consents: ConsentsRepository,
    private readonly providers: PaymentProviders,
    private readonly discounts: DiscountsRepository,
    private readonly ageBandSettings: AgeBandSettingsRepository,
  ) {}

  /**
   * The offer at `at`. `ticketsAt` prices the ticket types at another moment, for an order whose
   * total rests on a tier or a sale window that ended a little before: stock, capacity and
   * everything else are read as they stand at `at`.
   */
  of(tenantId: string, editionId: string, at = new Date(), ticketsAt = at): Promise<Offer> {
    return this.build(tenantId, editionId, at, ticketsAt, 'shop')
  }

  /**
   * What an org sells from outside the shop (docs/specs/0006-order-management.md, M2): the offer
   * as the shop would make it at `at` were it open, so the same catalog at the prices in force,
   * with merchandise sold alone whatever the shop lets a buyer do.
   */
  atDesk(tenantId: string, editionId: string, at = new Date()): Promise<Offer> {
    return this.build(tenantId, editionId, at, at, 'desk')
  }

  /**
   * What the edition's orgs see of the shop before it opens
   * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1-S3): its catalog as the open
   * shop would offer it at `at`, `open` saying whether it is, and no discount code to enter. It
   * names the seller as the shop's buyers will see it
   * (docs/specs/0029-seller-details-on-the-shops-pages.md, R5), and the provider only once the
   * shop opens. An `at` past is made at `now`, and without one it is made at the first moment from
   * `now` at which a ticket type is on sale; it names the moments the offer changes at
   * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md). What has been sold counts as it
   * stands now.
   */
  async preview(
    tenantId: string,
    editionId: string,
    at?: Date,
    now = new Date(),
  ): Promise<PreviewOffer> {
    // No read of a preview needs the moment shown, so the moments and the offer come of one batch.
    const read = await this.read(tenantId, editionId, 'preview', now)
    const moments = offerMoments(read.types, read.shop?.merchPreorderDeadline ?? null, now)
    const shown = previewMoment(read.types, moments, at)
    return {
      ...this.offered(read, shown, shown, 'preview'),
      at: shown.toISOString(),
      moments: moments.map((moment) => moment.toISOString()),
    }
  }

  /**
   * What the holder of a verification link sees of the shop before it opens
   * (docs/specs/0030-shop-verification-link.md, V2-V5): the preview's offer at its default
   * moment, with no moment to choose, naming the seller and the provider of the convention's live
   * account while one is connected, ready or not; never the test account, also in test mode. No
   * discount code is entered, and the shop is not open. Its caller found the link, and with it
   * the edition, published or not.
   */
  async verification(tenantId: string, editionId: string, now = new Date()): Promise<Offer> {
    const read = await this.read(tenantId, editionId, 'verification', now)
    const moments = offerMoments(read.types, read.shop?.merchPreorderDeadline ?? null, now)
    const shown = previewMoment(read.types, moments)
    return this.offered(read, shown, shown, 'verification')
  }

  /**
   * The offer the edition's orgs order from while its shop is in test mode
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, O1): the catalog as the open shop sells
   * it, paid through the convention's test account, naming the seller as the open shop will. Its
   * caller found the shop in test mode, the edition published or not.
   */
  test(tenantId: string, editionId: string, at = new Date(), ticketsAt = at): Promise<Offer> {
    return this.build(tenantId, editionId, at, ticketsAt, 'test')
  }

  private async build(
    tenantId: string,
    editionId: string,
    at: Date,
    ticketsAt: Date,
    mode: Mode,
  ): Promise<Offer> {
    return this.offered(await this.read(tenantId, editionId, mode, at), at, ticketsAt, mode)
  }

  /**
   * Everything the offer holds, sent together: none of it waits for another's answer, so it costs
   * one round trip. What a closed shop or a mode does not show is read all the same and left out
   * when the offer is made; only what the mode alone rules out is not read. `at` is the moment a
   * discount code must be usable at, which a preview does not ask.
   */
  private async read(tenantId: string, editionId: string, mode: Mode, at: Date) {
    const testing = mode === 'test'
    const [
      shop,
      documents,
      readyProvider,
      seller,
      held,
      types,
      listedAddOns,
      listedItems,
      ageBandSettings,
      discountCodesUsable,
      consents,
      customFields,
    ] = await inOrder(
      this.offers.shop(editionId),
      this.documents.list(editionId),
      // A test is paid through the test account; a verification link names the live account
      // however far it is from ready, and never the test account.
      mode === 'verification'
        ? this.offers.connectedProvider(tenantId)
        : this.offers.provider(tenantId, testing ? 'test' : 'live'),
      this.offers.seller(tenantId),
      this.offers.held(editionId),
      this.ticketTypes.list(editionId),
      this.addOns.list(editionId),
      this.items.list(editionId),
      this.ageBandSettings.of(editionId),
      mode === 'preview' || mode === 'verification'
        ? false
        : this.discounts.anyUsable(editionId, at),
      this.consents.list(editionId),
      this.customFields.list(editionId),
    )
    return {
      shop,
      documents,
      readyProvider,
      seller,
      held,
      types,
      listedAddOns,
      listedItems,
      ageBandSettings,
      discountCodesUsable,
      consents,
      customFields,
    }
  }

  /** The offer made of what was read, as `mode` shows it at `at`. */
  private offered(
    {
      shop,
      documents,
      readyProvider,
      seller,
      held,
      types,
      listedAddOns,
      listedItems,
      ageBandSettings,
      discountCodesUsable,
      consents,
      customFields,
    }: Awaited<ReturnType<OfferService['read']>>,
    at: Date,
    ticketsAt: Date,
    mode: Mode,
  ): Offer {
    const desk = mode === 'desk'
    const testing = mode === 'test'
    const open = shop?.openedAt != null
    // The seller's details and the provider are for buyers: they stay behind the shop permission
    // until the edition's shop is open, but for the orgs who see the shop as its buyers will, in
    // its preview and its test (docs/specs/0029-seller-details-on-the-shops-pages.md, R5). A test
    // is paid through the test account.
    const named = mode === 'verification'
    const provider = testing || open || named ? readyProvider : undefined
    const pages = provider && this.providers.pages(provider)
    const footer = {
      testing,
      salesClosedMessage: shop?.salesClosedMessage ?? null,
      currency: SHOP_CURRENCY,
      seller: open || mode === 'preview' || named || testing ? seller : null,
      provider:
        provider && pages
          ? { name: provider, methods: pages.methods, ...pages.requirements }
          : null,
      // The newest version of each document the shop shows; one with no version links nothing.
      documents: shownDocuments(documents),
    } as const
    if (mode === 'shop' && !open) {
      // A closed shop offers nothing: what it sells is not for anyone to read yet, nor what it
      // says of its age bands, which may still be a draft.
      return {
        ...footer,
        open: false,
        onSale: false,
        ageBands: null,
        ageBandSettings: NO_AGE_BAND_SETTINGS,
        guardianConsentFormUrl: null,
        merchPreorderDeadline: null,
        merchOnly: false,
        discountCodesUsable: false,
        consents: [],
        customFields: [],
        ticketTypes: [],
        addOns: [],
        items: [],
      }
    }

    const ticketTypes = types.flatMap(
      (type) => offeredTicketType(type, ticketsAt, held.ticketTypes.get(type.id) ?? 0) ?? [],
    )
    const addOns = listedAddOns
      .filter((addOn) => !addOn.hidden)
      .map((addOn) => offeredAddOn(addOn, held.addOns.get(addOn.id) ?? 0))
    const items = listedItems
      .filter((item) => !item.hidden)
      .map((item) => offeredItem(item, at, shop?.merchPreorderDeadline ?? null, held.variants))
    // At the desk merchandise is always sold alone, so that what ran out of it is named.
    const merchOnly =
      desk ||
      (shop?.merchOnlyEnabled === true &&
        items.some((item) => item.variants.some((variant) => variant.maxQuantity > 0)))
    const newest = new Map(documents.map((document) => [document.id, document.versions[0]?.id]))

    return {
      ...footer,
      // The desk and a test sell from a shop that is not open as from an open one; a preview says
      // what the shop is.
      // A verification link is of a shop that is not open.
      open: named ? false : mode === 'preview' ? open : true,
      onSale: merchOnly || ticketTypes.some((type) => type.state === 'on-sale'),
      ageBands:
        shop?.teenFromAge == null || shop.adultFromAge === null
          ? null
          : {
              teenFromAge: shop.teenFromAge,
              adultFromAge: shop.adultFromAge,
              seniorFromAge: shop.seniorFromAge,
            },
      ageBandSettings,
      guardianConsentFormUrl: shop?.guardianConsentFormUrl ?? null,
      merchPreorderDeadline: shop?.merchPreorderDeadline?.toISOString() ?? null,
      merchOnly,
      discountCodesUsable,
      consents: consents
        .filter((consent) => !consent.hidden)
        .map((consent) => ({
          id: consent.id,
          text: consent.text,
          isRequired: consent.isRequired,
          documentVersionId: (consent.documentId && newest.get(consent.documentId)) ?? null,
        })),
      customFields: customFields
        .filter((field) => !field.hidden)
        .map(({ id, label, isRequired }) => ({ id, label, isRequired })),
      ticketTypes,
      addOns,
      items,
    }
  }
}
