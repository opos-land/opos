import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type TenantContextService } from '../src/common/als/tenant-context.service'
import { AccessRepository } from '../src/common/permissions/access.repository'
import { LogoRepository } from '../src/modules/branding/logo.repository'
import { AddOnsRepository } from '../src/modules/catalog/add-ons.repository'
import { MerchandiseRepository } from '../src/modules/catalog/merchandise.repository'
import { DiscountsRepository } from '../src/modules/checkout/discounts.repository'
import { MyOrdersRepository } from '../src/modules/buyer-orders/my-orders.repository'
import { OrderLinksRepository } from '../src/modules/buyer-orders/order-links.repository'
import { OfferRepository } from '../src/modules/checkout/offer.repository'
import {
  type OrdersNamed,
  OrdersRepository,
  theOrder,
} from '../src/modules/checkout/orders.repository'
import { LinkPreviewsRepository } from '../src/modules/link-previews/link-previews.repository'
import { PartnersRepository } from '../src/modules/partners/partners.repository'
import { PaymentsRepository } from '../src/modules/checkout/payments.repository'
import { RemindersRepository } from '../src/modules/reminders/reminders.repository'
import { ScannersRepository } from '../src/modules/scanner/scanners.repository'
import { ScansRepository } from '../src/modules/scanner/scans.repository'
import { DocumentsRepository } from '../src/modules/shop/documents.repository'
import { ShopVerificationLinksRepository } from '../src/modules/shop/shop-verification-links.repository'
import { InvitationsRepository } from '../src/modules/tenants/invitations.repository'
import { deleteCreatedAccounts } from './auth'
import { createHash, randomUUID } from 'node:crypto'
import {
  addAddOn,
  addAddOnPicture,
  addDocument,
  addEdition,
  addEditionAccess,
  addInvitation,
  addLinkPreviewImages,
  addLogo,
  addMerchandiseItem,
  addOrder,
  addOrderLinkWithToken,
  addPaymentAttempt,
  addOrg,
  addPartnerWithLogo,
  addQrCode,
  addScanner,
  addTicketType,
  addVerificationLinkWithToken,
  aQrCode,
  closeTenantDb,
  connectFake,
  deleteCreatedTenants,
  member,
  type Member,
  queueOrderEmail,
  setCatalogSettings,
  setColumn,
  setPublished,
  storedMembership,
  storedRows,
  tenantWithHead,
  withoutRls,
} from './tenants'

// The reads that decide which tenant a request acts in filter on the tenant of the transaction
// themselves, besides RLS: these run them on a connection that bypasses RLS.

/** A TenantContextService whose transaction is `tx`, as the repositories read it. */
const contextOf = (tx: unknown) => ({ tx: () => tx }) as unknown as TenantContextService

let a: Awaited<ReturnType<typeof tenantWithHead>>
let b: Awaited<ReturnType<typeof tenantWithHead>>
let orgOfB: Member
let orgOfBMembership: string
let editionOfB: string
const jtiOfB = randomUUID()

beforeAll(async () => {
  ;[a, b] = await Promise.all([tenantWithHead(), tenantWithHead()])
  orgOfB = await member()
  orgOfBMembership = await addOrg(b.id, orgOfB, { settings: 'write' })
  editionOfB = await addEdition(b.id)
  await addEditionAccess(b.id, orgOfBMembership, editionOfB, { program: 'read' })
  await withoutRls(b.id, (tx) =>
    new InvitationsRepository(contextOf(tx)).recordAcceptance(b.id, jtiOfB),
  )
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
})

describe('activeMembership', () => {
  it("finds no membership of another tenant in this tenant's transaction", async () => {
    const found = await withoutRls(a.id, (tx) =>
      new AccessRepository(contextOf(tx)).activeMembership(orgOfB.id),
    )
    expect(found).toBeNull()
  })

  it('finds the membership of the tenant in context', async () => {
    const found = await withoutRls(b.id, (tx) =>
      new AccessRepository(contextOf(tx)).activeMembership(orgOfB.id),
    )
    expect(found).toMatchObject({ role: 'org', settingsAccess: 'write' })
  })
})

// The logo a tenant's address names decides which file anyone may read.
describe("a convention's logo", () => {
  it("finds no logo of another tenant in this tenant's transaction", async () => {
    const logo = await addLogo(b.id)

    expect(await withoutRls(a.id, (tx) => new LogoRepository(contextOf(tx)).find(a.id))).toBeNull()
    expect(await withoutRls(a.id, (tx) => new LogoRepository(contextOf(tx)).find(b.id))).toEqual(
      logo,
    )
  })
})

// The version a tenant's address names decides which file anyone may download.
describe('the file of a published version', () => {
  it("finds no version of another tenant in this tenant's transaction", async () => {
    const document = await addDocument(b.id, editionOfB, 'shop-terms')
    const [versionId] = document.versionIds
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) =>
        new DocumentsRepository(contextOf(tx)).versionFile(tenantId, versionId!),
      )

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toEqual({ fileId: document.fileIds[0], editionId: editionOfB })
  })
})

describe('a file of merchandise that is for everyone', () => {
  it("finds no picture and no size chart of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const item = await addMerchandiseItem(b.id, editionOfB, { sized: true, pictures: 1 })
    const find = (tenantId: string, fileId: string) =>
      withoutRls(a.id, (tx) => new MerchandiseRepository(contextOf(tx)).shownFile(tenantId, fileId))

    for (const [fileId, kind] of [
      [item.pictureFileIds[0]!, 'merchandise-picture'],
      [item.chartFileId!, 'merchandise-size-chart'],
    ] as const) {
      expect(await find(a.id, fileId)).toBeUndefined()
      expect(await find(b.id, fileId)).toEqual({ kind, fileId, editionId: editionOfB })
    }
  })
})

describe('the picture of an add-on that is for everyone', () => {
  it("finds no picture of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const addOn = await addAddOn(b.id, editionOfB)
    const fileId = await addAddOnPicture(b.id, editionOfB, addOn)
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) =>
        new AddOnsRepository(contextOf(tx)).shownPictureFile(tenantId, fileId),
      )

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toEqual({ fileId, editionId: editionOfB })
  })
})

describe('the logo of a partner that is for everyone', () => {
  it("finds no logo of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const { fileId } = await addPartnerWithLogo(b.id, editionOfB)
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) =>
        new PartnersRepository(contextOf(tx)).shownLogoFile(tenantId, fileId),
      )

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toEqual({ fileId, editionId: editionOfB })
  })
})

// The pictures of shared links that anyone reads (docs/specs/0024-link-previews.md, I5): the
// convention's, and those of a published edition's page and shop.
describe('the picture of a shared link that is for everyone', () => {
  it("finds no picture of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const pictures = await addLinkPreviewImages(b.id, editionOfB)
    const find = (tenantId: string, fileId: string) =>
      withoutRls(a.id, (tx) =>
        new LinkPreviewsRepository(contextOf(tx)).publicFile(tenantId, fileId),
      )

    expect(await find(a.id, pictures.convention)).toBeUndefined()
    expect(await find(b.id, pictures.convention)).toEqual({
      fileId: pictures.convention,
      editionId: null,
    })
    for (const fileId of [pictures.edition, pictures.shop]) {
      expect(await find(a.id, fileId)).toBeUndefined()
      expect(await find(b.id, fileId)).toEqual({ fileId, editionId: editionOfB })
    }
  })

  it("reads no description and no picture of another tenant's page in this tenant's transaction", async () => {
    const t = await tenantWithHead()
    const pictures = await addLinkPreviewImages(t.id, await addEdition(t.id))
    const read = (tenantId: string) =>
      withoutRls(a.id, (tx) => new LinkPreviewsRepository(contextOf(tx)).convention(tenantId))

    expect(await read(t.id)).toEqual({
      description: null,
      image: { fileId: pictures.convention },
    })
    expect((await read(a.id)).image?.fileId).not.toBe(pictures.convention)
  })
})

// A scanner's requests name no tenant: its token does, by a lookup across tenants. What the
// device may then do, and what it reads, is found in that tenant alone
// (docs/specs/0007-scanner.md, Tenant isolation and permissions).
describe('what a scanner opens', () => {
  it("finds no scanner of another tenant in this tenant's transaction", async () => {
    const scanner = await addScanner(b.id, editionOfB)
    const tokenHash = createHash('sha256').update(scanner.token).digest('hex')
    const find = (tenantId: string, by = { tokenHash }) =>
      withoutRls(a.id, (tx) =>
        new ScannersRepository(contextOf(tx)).standing(tenantId, scanner.id, new Date(), by),
      )

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toMatchObject({ id: scanner.id, tenantId: b.id })
    // Nor by a token the scanner does not hold.
    expect(await find(b.id, { tokenHash: 'f'.repeat(64) })).toBeUndefined()
  })

  it("reads no QR code, no order and no line of another tenant in this tenant's transaction", async () => {
    const ticketTypeId = await addTicketType(b.id, editionOfB)
    const order = await addOrder(b.id, editionOfB, { status: 'paid', ticketTypeId })
    const code = aQrCode()
    const codeId = await addQrCode(b.id, editionOfB, order.id, code)
    const scanner = await addScanner(b.id, editionOfB)
    const line = (await storedRows('order_lines', b.id)).find((row) => row.order_id === order.id)!
    const lineId = String(line.id)
    const hash = createHash('sha256').update(code).digest('hex')
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => {
        const scans = new ScansRepository(contextOf(tx))
        const scanners = new ScannersRepository(contextOf(tx))
        await scanners.touch(tenantId, scanner.id, new Date())
        return {
          code: await scans.code(tenantId, hash),
          orders: await scans.orders(tenantId, editionOfB, codeId),
          names: await scanners.names(tenantId, editionOfB),
          // A real line of the other tenant, and its real scanner.
          marked: await scans.handOut(tenantId, order.id, [lineId], scanner.id, new Date()),
          mark: await scans.mark(tenantId, lineId),
        }
      })
    const used = async () =>
      (await storedRows('scanner_devices', b.id)).find((row) => row.id === scanner.id)!.last_used_at

    expect(await read(a.id)).toEqual({
      code: undefined,
      orders: [],
      names: undefined,
      marked: [],
      mark: undefined,
    })
    // Nothing of the other tenant was written either: the line and the scanner are as they were.
    expect((await storedRows('order_lines', b.id)).find((row) => row.id === lineId)).toMatchObject({
      handed_out_at: null,
      handed_out_by: null,
    })
    expect(await used()).toBeNull()

    expect(await read(b.id)).toMatchObject({
      code: { id: codeId, editionId: editionOfB },
      orders: [{ id: order.id }],
      marked: [lineId],
      mark: { scanner: expect.any(String) as string },
    })
    expect(await used()).not.toBeNull()
  })
})

// What a verification link opens (docs/specs/0030-shop-verification-link.md): its routes name no
// tenant, so every read of the link and of what it shows names the tenant its hash answered.
describe('a verification link', () => {
  it("reads no link, edition or picture of another tenant in this tenant's transaction", async () => {
    const token = await addVerificationLinkWithToken(b.id, editionOfB)
    const hash = createHash('sha256').update(token).digest('hex')
    const addOn = await addAddOn(b.id, editionOfB)
    const fileId = await addAddOnPicture(b.id, editionOfB, addOn)
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => {
        const links = new ShopVerificationLinksRepository(contextOf(tx))
        return {
          opened: await links.opened(tenantId, hash, new Date()),
          picture: await new AddOnsRepository(contextOf(tx)).shownPictureFile(
            tenantId,
            fileId,
            editionOfB,
          ),
        }
      })

    expect(await read(a.id)).toEqual({ opened: undefined, picture: undefined })
    const found = await read(b.id)
    expect(found.opened?.edition.id).toBe(editionOfB)
    expect(found.picture).toEqual({ fileId, editionId: editionOfB })
  })

  it("finds the current link of an edition for its own tenant alone, in either tenant's transaction", async () => {
    // A link of its own: this test names none of another's. `current` names the tenant of the
    // transaction itself, in a context that says whose it is.
    const edition = await addEdition(b.id)
    await addVerificationLinkWithToken(b.id, edition)
    const current = (tenantId: string) =>
      withoutRls(tenantId, (tx) =>
        new ShopVerificationLinksRepository({
          tx: () => tx,
          tenant: () => ({ id: tenantId }),
        } as unknown as TenantContextService).current(edition, new Date()),
      )

    expect(await current(b.id)).toEqual({ expiresAt: expect.any(Date) as Date })
    expect(await current(a.id)).toBeUndefined()
  })
})

// What an order link opens (docs/specs/0009-buyer-self-service.md): its routes name no tenant,
// so every read of the link and its order names the tenant the link's hash answered.
describe('an order link', () => {
  it("reads no link, order, line, QR code or document of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const ticketTypeId = await addTicketType(b.id, editionOfB)
    const order = await addOrder(b.id, editionOfB, { status: 'paid', ticketTypeId })
    await addQrCode(b.id, editionOfB, order.id, aQrCode())
    const token = await addOrderLinkWithToken(b.id, editionOfB, order.id)
    const hash = createHash('sha256').update(token).digest('hex')
    await queueOrderEmail(b.id, editionOfB, order.id, 'order-link', 'buyer@example.test')
    await setCatalogSettings(b.id, editionOfB, { pickupInformation: 'At the desk.' })
    const document = await addDocument(b.id, editionOfB, 'shop-terms')
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => {
        const links = new OrderLinksRepository(contextOf(tx))
        const documents = new DocumentsRepository(contextOf(tx))
        // Each read by the order's identifier, which names no tenant, and by the link's hash.
        const reads = async (named: OrdersNamed) => ({
          lines: [...(await links.linesOf(tenantId, named))],
          qrCode: [...(await links.qrCodesOf(tenantId, named))],
          pickUp: [...(await links.pickupOf(tenantId, named))],
          documents: (await documents.ofOrders(tenantId, named)).map(({ id }) => id),
        })
        return {
          link: await links.opened(tenantId, hash),
          ofOrder: await reads(theOrder(order.id)),
          ofLink: await reads(links.ofLink(tenantId, hash)),
          queued: await links.linkQueuedSince(tenantId, order.id, new Date(0)),
        }
      })

    const nothing = { lines: [], qrCode: [], pickUp: [], documents: [] }
    expect(await read(a.id)).toEqual({
      link: undefined,
      ofOrder: nothing,
      ofLink: nothing,
      queued: false,
    })
    const everything = {
      lines: [[order.id, [expect.objectContaining({ kind: 'ticket' })]]],
      qrCode: [[order.id, expect.objectContaining({ code: 'sealed' })]],
      pickUp: [[editionOfB, 'At the desk.']],
      // Other tests of this file add documents to the same edition.
      documents: expect.arrayContaining([document.id]) as string[],
    }
    expect(await read(b.id)).toEqual({
      link: {
        expiresAt: expect.any(Date) as Date,
        order: expect.objectContaining({ id: order.id, tenantId: b.id }) as object,
      },
      ofOrder: everything,
      ofLink: everything,
      queued: true,
    })
  })
})

// The job of the pre-edition reminder has no tenant in context: its reads name the tenant its
// cross-tenant lookup answered (docs/specs/0011-pre-edition-reminder.md).
describe('the reminder of an edition', () => {
  it("reads no edition and no recipient of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    await setCatalogSettings(b.id, editionOfB, { reminderDaysBefore: 3 })
    const order = await addOrder(b.id, editionOfB, { status: 'paid' })
    await addQrCode(b.id, editionOfB, order.id, aQrCode())
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => {
        const reminders = new RemindersRepository(contextOf(tx))
        return {
          pending: await reminders.pending(tenantId, editionOfB),
          recipients: await reminders.recipients(tenantId, editionOfB),
        }
      })

    expect(await read(a.id)).toEqual({ pending: undefined, recipients: [] })
    const own = await read(b.id)
    expect(own.pending).toMatchObject({ daysBefore: 3 })
    // Among the paid orders of the edition the other tests of this file left there.
    expect(own.recipients).toContainEqual({ orderId: order.id, email: 'buyer@example.test' })
  })
})

// The routes of an account's own orders have no permission to check: their reads are the guard
// (docs/specs/0009-buyer-self-service.md, U4).
describe("an account's own orders", () => {
  it("lists and finds no order of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const ticketTypeId = await addTicketType(b.id, editionOfB)
    const order = await addOrder(b.id, editionOfB, { status: 'paid', ticketTypeId })
    await addQrCode(b.id, editionOfB, order.id, aQrCode())
    const more = await addOrder(b.id, editionOfB, { status: 'paid' })
    await setColumn('orders', more.id, 'extends_order_id', order.id)
    // A "Buy more" order that still awaits payment, and holds an add-on meanwhile.
    const addOnId = await addAddOn(b.id, editionOfB)
    const pending = await addOrder(b.id, editionOfB, { addOnIds: [addOnId] })
    await setColumn('orders', pending.id, 'extends_order_id', order.id)
    const buyer = await member()
    const of = { tenantId: b.id, editionId: editionOfB }
    await withoutRls(b.id, async (tx) => {
      const orders = new OrdersRepository(contextOf(tx))
      await orders.attach({ ...of, orderId: order.id }, buyer.id)
      await orders.attach({ ...of, orderId: more.id }, buyer.id)
    })
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => {
        const orders = new OrdersRepository(contextOf(tx))
        const mine = new MyOrdersRepository(contextOf(tx))
        const links = new OrderLinksRepository(contextOf(tx))
        return {
          listed: (await mine.list(tenantId, buyer.id)).length,
          own: await orders.own(tenantId, buyer.id, order.id),
          bought: await orders.boughtWith(tenantId, buyer.id, order.id),
          // What was bought on the codes of the account's orders, each by its identifier.
          boughtOn: [...(await orders.boughtOn(tenantId, mine.ofAccount(tenantId, buyer.id)))],
          // The QR codes of the orders the account still holds.
          held: [
            ...(await links.qrCodesOf(
              tenantId,
              mine.heldBy(tenantId, buyer.id, 'buyer@example.test'),
            )),
          ],
          code: await orders.codeToJoin({ tenantId, orderId: more.id }),
        }
      })

    expect(await read(a.id)).toEqual({
      listed: 0,
      own: undefined,
      bought: { ticketTypeId: null, addOnIds: [], itemIds: [] },
      boughtOn: [],
      held: [],
      code: undefined,
    })
    expect(await read(b.id)).toMatchObject({
      listed: 2,
      own: { id: order.id, status: 'paid' },
      bought: { ticketTypeId, addOnIds: [addOnId], itemIds: [] },
      boughtOn: [[order.id, { ticketTypeId, addOnIds: [addOnId], itemIds: [] }]],
      held: [[order.id, expect.objectContaining({ code: 'sealed' })]],
      code: expect.any(String) as string,
    })
  })

  it('reads nothing bought on the QR code of an order on another account', async () => {
    await setPublished(editionOfB, true)
    const ticketTypeId = await addTicketType(b.id, editionOfB)
    const order = await addOrder(b.id, editionOfB, { status: 'paid', ticketTypeId })
    await addQrCode(b.id, editionOfB, order.id, aQrCode())
    const [buyer, other] = [await member(), await member()]
    const boughtBy = (accountId: string) =>
      withoutRls(b.id, async (tx) => {
        const orders = new OrdersRepository(contextOf(tx))
        await orders.attach({ tenantId: b.id, editionId: editionOfB, orderId: order.id }, buyer.id)
        return orders.boughtWith(b.id, accountId, order.id)
      })

    expect(await boughtBy(other.id)).toEqual({ ticketTypeId: null, addOnIds: [], itemIds: [] })
    expect(await boughtBy(buyer.id)).toEqual({ ticketTypeId, addOnIds: [], itemIds: [] })
  })
})

// The reads that decide which order a buyer opens, and in which edition an account buys.
describe('an order a buyer opens', () => {
  const payments = (tx: unknown) =>
    new PaymentsRepository(
      contextOf(tx),
      new OfferRepository(contextOf(tx)),
      new DiscountsRepository(contextOf(tx)),
    )

  it("finds no order of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const order = await addOrder(b.id, editionOfB)
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) => payments(tx).order(tenantId, order.id))

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toMatchObject({ id: order.id, tenantId: b.id })
  })

  it("finds no account of another tenant's order in this tenant's transaction", async () => {
    const order = await addOrder(b.id, editionOfB)
    await withoutRls(b.id, (tx) =>
      new OrdersRepository(contextOf(tx)).attach(
        { tenantId: b.id, editionId: editionOfB, orderId: order.id },
        orgOfB.id,
      ),
    )
    const isOf = (tenantId: string) =>
      withoutRls(a.id, (tx) => payments(tx).isOf(tenantId, order.id, orgOfB.id))

    expect(await isOf(a.id)).toBe(false)
    expect(await isOf(b.id)).toBe(true)
  })

  it("finds no attempt of another tenant's order in this tenant's transaction", async () => {
    const order = await addOrder(b.id, editionOfB)
    const attemptId = await addPaymentAttempt(b.id, editionOfB, order.id, { status: 'started' })
    const read = (tenantId: string) =>
      withoutRls(a.id, async (tx) => ({
        attempt: await payments(tx).attempt(tenantId, attemptId),
        attempts: await payments(tx).attempts(tenantId, order.id),
        order: await payments(tx).orderOf(tenantId, payments(tx).ofAttempt(tenantId, attemptId)),
      }))

    expect(await read(a.id)).toEqual({ attempt: undefined, attempts: [], order: undefined })
    expect(await read(b.id)).toMatchObject({
      attempt: { id: attemptId, tenantId: b.id },
      attempts: [{ id: attemptId }],
      order: { id: order.id },
    })
  })

  it("finds no provider account of another tenant's order in this tenant's transaction", async () => {
    const order = await addOrder(b.id, editionOfB)
    // An account of this tenant too: only the join's own tenant keeps it from the other's order.
    await Promise.all([connectFake(a.id), connectFake(b.id)])
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) => payments(tx).providerAccountOf(tenantId, theOrder(order.id)))

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toMatchObject({ provider: 'fake' })
  })

  it("finds no published edition of another tenant in this tenant's transaction", async () => {
    await setPublished(editionOfB, true)
    const find = (tenantId: string) =>
      withoutRls(a.id, (tx) =>
        new OrdersRepository(contextOf(tx)).publishedEdition(tenantId, editionOfB),
      )

    expect(await find(a.id)).toBeUndefined()
    expect(await find(b.id)).toEqual({ id: editionOfB })
  })
})

describe('editionAccess', () => {
  it("finds no edition of another tenant in this tenant's transaction", async () => {
    const headOfA = (await storedMembership(a.id, a.head.id))!.id
    const found = await withoutRls(a.id, (tx) =>
      new AccessRepository(contextOf(tx)).editionAccess(headOfA, editionOfB),
    )
    expect(found).toBeUndefined()
  })
})

describe('editionAccessOf', () => {
  const access = (tenantId: string, accountId: string, editionId: string) =>
    withoutRls(tenantId, (tx) =>
      new AccessRepository(contextOf(tx)).editionAccessOf(accountId, editionId),
    )

  it("finds no edition of another tenant in this tenant's transaction", async () => {
    expect(await access(a.id, a.head.id, editionOfB)).toBeUndefined()
    expect(await access(a.id, orgOfB.id, editionOfB)).toBeUndefined()
    expect(await access(b.id, orgOfB.id, editionOfB)).toMatchObject({ programAccess: 'read' })
  })

  it('reads the membership of this tenant, of an account that is a member of another too', async () => {
    const both = await member()
    const editionOfA = await addEdition(a.id)
    const inA = await addOrg(a.id, both)
    const inB = await addOrg(b.id, both)
    await addEditionAccess(a.id, inA, editionOfA, { program: 'write' })
    await addEditionAccess(b.id, inB, editionOfB, { program: 'read' })

    // Read without the tenant of the membership, one of the two would find the other tenant's
    // membership first, which has no row for the edition.
    expect(await access(a.id, both.id, editionOfA)).toMatchObject({ programAccess: 'write' })
    expect(await access(b.id, both.id, editionOfB)).toMatchObject({ programAccess: 'read' })
  })

  it('gives a member of another tenant no access to an edition of this one', async () => {
    const editionOfA = await addEdition(a.id)
    expect(await access(a.id, orgOfB.id, editionOfA)).toBeNull()
  })

  it('gives an expired membership no access, whatever its row for the edition says', async () => {
    const gone = await member()
    const editionOfA = await addEdition(a.id)
    const membership = await addOrg(a.id, gone, { expired: true })
    await addEditionAccess(a.id, membership, editionOfA, { program: 'write' })

    expect(await access(a.id, gone.id, editionOfA)).toBeNull()
    // The row is there: read by the membership's id, which asks nothing of its expiry.
    const byMembership = await withoutRls(a.id, (tx) =>
      new AccessRepository(contextOf(tx)).editionAccess(membership, editionOfA),
    )
    expect(byMembership).toMatchObject({ programAccess: 'write' })
  })
})

describe('editionRows', () => {
  it("lists no edition row of another tenant's membership", async () => {
    const rows = await withoutRls(a.id, (tx) =>
      new AccessRepository(contextOf(tx)).editionRows(orgOfBMembership),
    )
    expect([...rows.keys()]).toEqual([])
  })
})

describe('the reads of an invitation', () => {
  const invitations = (tx: unknown) => new InvitationsRepository(contextOf(tx))

  it("finds no member of another tenant in this tenant's transaction", async () => {
    expect(await withoutRls(a.id, (tx) => invitations(tx).isMember(orgOfB.id))).toBe(false)
  })

  it('finds none of the editions of another tenant', async () => {
    const found = await withoutRls(a.id, (tx) => invitations(tx).existingEditions([editionOfB]))
    expect([...found]).toEqual([])
  })

  it('finds no invitation another tenant accepted', async () => {
    expect(await withoutRls(a.id, (tx) => invitations(tx).isAccepted(jtiOfB))).toBe(false)
  })

  it('finds, lists and removes no invitation another tenant sent', async () => {
    const email = 'filters@example.test'
    const [sender] = await storedRows('tenant_memberships', b.id)
    const sent = await addInvitation(b.id, String(sender!.id), { email, editions: [editionOfB] })

    const [found, byEmail, listed, removed, cleared] = await withoutRls(a.id, async (tx) => [
      await invitations(tx).pending(sent),
      await invitations(tx).pendingFor(email),
      await invitations(tx).list(),
      await invitations(tx).remove(sent),
      await invitations(tx).clear([sent], new Date(Date.now() + 365 * 24 * 3600 * 1000)),
      await invitations(tx).removeFor(email),
    ])
    expect(found).toBeUndefined()
    expect(byEmail).toBeUndefined()
    expect(listed).toEqual([])
    expect(removed).toBe(false)
    expect(cleared).toBe(0)
    expect((await withoutRls(b.id, (tx) => invitations(tx).pending(sent)))?.email).toBe(email)
  })
})

describe('the tenant of an invitation', () => {
  it.each(['a', 'b'] as const)('is the tenant of the transaction, %s', async (which) => {
    const tenant = which === 'a' ? a : b
    const found = await withoutRls(tenant.id, (tx) =>
      new InvitationsRepository(contextOf(tx)).tenant(),
    )
    expect(found?.id).toBe(tenant.id)
  })
})
