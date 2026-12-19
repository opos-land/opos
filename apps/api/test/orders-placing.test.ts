import { createHash, randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  botCheckChallengeSchema,
  botCheckToken,
  MAX_AMOUNT_MINOR,
  MAX_ORDER_TOTAL_MINOR,
  MAX_UNPAID_ORDERS,
  type Offer,
  ORDER_NUMBER_ALPHABET,
  type PlacedOrder,
  RESULT_TOKEN_HEADER,
} from '@opos/contract'
import { open, orderQrCodeOf, sealingKey } from '@opos/db/sealed'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { createApp } from './app'
import { createAccount, deleteCreatedAccounts, session, signIn } from './auth'
import {
  addAddOn,
  addConsent,
  addCustomField,
  addDiscountCode,
  addDocumentVersion,
  addEdition,
  addMerchandiseItem,
  addOrder,
  addOrderLinkWithToken,
  addEditionAccess,
  addOrg,
  addTicketType,
  closeShop,
  connectFake,
  endTesting,
  closeTenantDb,
  deleteCreatedTenants,
  makeShopReady,
  member,
  type Member,
  offerWith,
  openShop,
  setCatalogSettings,
  setColumn,
  setPublished,
  startTesting,
  storedRows,
  suspend,
  tenantWithHead,
} from './tenants'

// Placing an order (docs/specs/0004-checkout-and-orders.md, O1-O13): the API enforces every rule
// the shop displays, so nothing is bought by going around the page. A visitor places one under an
// email typed twice, an account under its own.

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const MINUTE = 60_000
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString()
const ahead = (minutes: number) => new Date(Date.now() + minutes * MINUTE).toISOString()

type Row = Record<string, unknown>

/** A moment as a stored row holds it: text, as the database writes it. */
const moment = (stored: unknown) => new Date(String(stored)).getTime()

/** A published edition with an open shop and one ticket type at 100.00. */
async function shop(ticketType: Parameters<typeof addTicketType>[2] = {}) {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  await setPublished(edition, true)
  const ready = await makeShopReady(t.id, edition)
  await openShop(t.id, edition)
  const standard = await addTicketType(t.id, edition, { name: 'Standard', ...ticketType })
  const editions = await request(app.getHttpServer()).get(`/public/tenants/${t.slug}/editions`)
  const slug = (editions.body as { slug: string }[])[0]!.slug
  const path = `/public/tenants/${t.slug}/editions/${slug}/shop/orders`
  /** The body of a visitor's order for the ticket type, as the page would send it. */
  const order = (changes: Row = {}) => ({
    cart: { ticket: { ticketTypeId: standard } },
    holderName: 'Ada',
    ageBand: 'adult',
    email: 'buyer@example.test',
    emailConfirmation: 'buyer@example.test',
    providerConsentAccepted: true,
    expectedTotalMinor: 10000,
    botCheckToken: STAND_IN_TOKEN,
    ...changes,
  })
  const place = (changes: Row = {}) => request(app.getHttpServer()).post(path).send(order(changes))
  /** The same order as an account sends it: with no email, which is the account's own. */
  const placeAs = (who: Member, changes: Row = {}) =>
    request(app.getHttpServer())
      .post(`/editions/${edition}/shop/orders`)
      .use(session(who.token))
      .set('X-Tenant-Slug', t.slug)
      .send(
        Object.fromEntries(
          Object.entries(order(changes)).filter(([key]) => !key.startsWith('email')),
        ),
      )
  const orders = () => storedRows('orders', t.id)
  return { t, edition, slug, path, standard, ready, order, place, placeAs, orders }
}

type Shop = Awaited<ReturnType<typeof shop>>

const placed = (res: { body: unknown }) => res.body as PlacedOrder

describe('a placed order', () => {
  it('awaits its payment, holds what it took for thirty minutes and keeps the prices it was placed at', async () => {
    const s = await shop({ supporterPrices: [25000] })
    const room = await addAddOn(s.t.id, s.edition, { name: 'Room', amountMinor: 2500 })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { name: 'Pin', stock: 5 })
    await offerWith(s.t.id, s.edition, s.standard, { addOnIds: [room], itemIds: [pin.id] })
    const before = Date.now()

    const res = await s
      .place({
        cart: {
          ticket: { ticketTypeId: s.standard, supporterPriceMinor: 25000 },
          addOnIds: [room],
          items: [{ variantId: pin.variantId, quantity: 2 }],
        },
        holderName: ' Ada Lovelace ',
        email: 'Buyer@Example.test',
        emailConfirmation: 'buyer@example.TEST',
        expectedTotalMinor: 25000 + 2500 + 2 * 5000,
      })
      .expect(201)

    const answer = placed(res)
    expect(answer).toEqual({
      orderId: expect.any(String) as string,
      number: expect.stringMatching(new RegExp(`^[${ORDER_NUMBER_ALPHABET}]{10}$`)) as string,
      status: 'awaiting-payment',
      totalMinor: 37500,
      resultToken: expect.any(String) as string,
    })
    // At least 128 random bits, and nothing of it stored as it is.
    expect(answer.resultToken.length).toBeGreaterThanOrEqual(22)
    const [order] = await s.orders()
    expect(order).toMatchObject({
      id: answer.orderId,
      number: answer.number,
      status: 'awaiting-payment',
      email: 'buyer@example.test',
      holder_name: 'Ada Lovelace',
      age_band: 'adult',
      total_minor: 37500,
      currency: 'PLN',
      holds: true,
      paid_at: null,
      guardian_consent_acknowledged_at: null,
    })
    expect(JSON.stringify(order)).not.toContain(answer.resultToken)
    const holdEnds = moment(order!.hold_ends_at)
    expect(holdEnds).toBeGreaterThanOrEqual(before + 30 * MINUTE)
    expect(holdEnds).toBeLessThanOrEqual(Date.now() + 30 * MINUTE)
    expect(moment(order!.provider_consent_accepted_at)).toBeGreaterThanOrEqual(before)

    const lines = await storedRows('order_lines', s.t.id)
    expect(
      lines.map((line) => [line.kind, line.quantity, line.unit_amount_minor, line.amount_minor]),
    ).toEqual(
      expect.arrayContaining([
        ['ticket', 1, 25000, 25000],
        ['add_on', 1, 2500, 2500],
        ['merchandise', 2, 5000, 10000],
      ]),
    )
    expect(lines).toHaveLength(3)
    // No payment yet: no QR code and no email.
    expect(await storedRows('order_qr_codes', s.t.id)).toEqual([])
    expect(await storedRows('order_emails', s.t.id)).toEqual([])
  })

  it('keeps the answers and the consents of its ticket holder, each consent with the version accepted', async () => {
    const s = await shop()
    const city = await addCustomField(s.t.id, s.edition, { label: 'City', isRequired: true })
    const fandom = await addCustomField(s.t.id, s.edition, { label: 'Fandom' })
    const terms = await addConsent(s.t.id, s.edition, { documentId: s.ready.terms.id })
    const news = await addConsent(s.t.id, s.edition, { text: 'News', isRequired: false })

    await s
      .place({
        customFieldAnswers: [{ fieldId: city, answer: ' Poznań ' }],
        consents: [{ consentId: terms, documentVersionId: s.ready.terms.versionIds[0] }],
      })
      .expect(201)

    expect(await storedRows('order_custom_field_answers', s.t.id)).toMatchObject([
      { custom_field_id: city, answer: 'Poznań' },
    ])
    const consents = await storedRows('order_consents', s.t.id)
    expect(consents).toMatchObject([
      { consent_id: terms, document_version_id: s.ready.terms.versionIds[0] },
    ])
    expect(moment(consents[0]!.accepted_at)).toBeGreaterThan(Date.now() - MINUTE)
    expect(JSON.stringify(consents)).not.toContain(news)
    expect(fandom).toBeDefined()
  })

  it('with nothing to pay is paid at once: a QR code, its confirmation queued, no provider consent', async () => {
    const s = await shop({ amountMinor: 0 })
    const buyer = await member()

    const res = await s
      .placeAs(buyer, { expectedTotalMinor: 0, providerConsentAccepted: false })
      .expect(201)

    expect(placed(res)).toMatchObject({ status: 'paid', totalMinor: 0 })
    const [order] = await s.orders()
    expect(order).toMatchObject({
      status: 'paid',
      holds: true,
      hold_ends_at: null,
      provider_consent_accepted_at: null,
    })
    expect(moment(order!.paid_at)).toBeGreaterThan(Date.now() - MINUTE)
    const codes = await storedRows('order_qr_codes', s.t.id)
    expect(codes).toHaveLength(1)
    // Found by its hash, and kept sealed: the code itself is in neither column, and opens with
    // the API's key for its own row alone.
    expect(String(codes[0]!.code)).toMatch(/^v1\./)
    const code = open(
      sealingKey(loadEnv().PAYMENT_CREDENTIALS_KEY),
      String(codes[0]!.code),
      orderQrCodeOf(s.t.id, String(codes[0]!.id)),
    )
    expect(code).toMatch(/^[A-Z2-7]{32}$/)
    expect(codes[0]!.code_hash).toBe(createHash('sha256').update(code).digest('hex'))
    expect(await storedRows('order_qr_code_orders', s.t.id)).toMatchObject([
      { order_id: order!.id, qr_code_id: codes[0]!.id },
    ])
    expect(await storedRows('order_emails', s.t.id)).toMatchObject([
      { kind: 'order-confirmation', recipient: buyer.email.toLowerCase(), sent_at: null },
    ])
    expect(await storedRows('payment_attempts', s.t.id)).toEqual([])
  })

  // docs/PRODUCT.md, Checkout and orders: an order with nothing to pay is placed only by an
  // account, whose address is confirmed, so that nobody's address is sent orders by a stranger.
  it('with nothing to pay is refused to a visitor, with nothing taken and nothing sent', async () => {
    const s = await shop({ amountMinor: 0, capacity: 1 })

    const res = await s.place({ expectedTotalMinor: 0, providerConsentAccepted: false })

    expect([res.status, (res.body as Row).code]).toEqual([403, 'order.account-required'])
    expect(await s.orders()).toEqual([])
    expect(await storedRows('order_emails', s.t.id)).toEqual([])
    // The last place of the ticket type is still there for an account.
    await s.placeAs(await member(), { expectedTotalMinor: 0 }).expect(201)
  })

  it('with nothing to pay tells a visitor who saw another total the new one first', async () => {
    const s = await shop({ amountMinor: 0 })

    const res = await s.place().expect(409)

    expect(res.body).toMatchObject({ code: 'order.total-changed', params: { totalMinor: 0 } })
    expect(await s.orders()).toEqual([])
  })

  it('of merchandise alone has no ticket, no age band and no custom field', async () => {
    const s = await shop()
    await addCustomField(s.t.id, s.edition, { label: 'City', isRequired: true })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: 5 })
    const alone = {
      cart: { ticket: null, items: [{ variantId: pin.variantId, quantity: 1 }] },
      ageBand: null,
      expectedTotalMinor: 5000,
    }

    // Merch-only orders are off until the edition turns them on.
    const off = await s.place(alone).expect(409)
    expect(off.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'merch-only' } })

    await setCatalogSettings(s.t.id, s.edition, { merchOnlyEnabled: true })
    await s.place(alone).expect(201)
    expect(await s.orders()).toMatchObject([{ age_band: null, total_minor: 5000 }])
    expect(await storedRows('order_lines', s.t.id)).toMatchObject([{ kind: 'merchandise' }])

    for (const changes of [
      { ageBand: 'adult' },
      { customFieldAnswers: [] as object[], ageBand: 'teen' },
    ]) {
      await s.place({ ...alone, ...changes }).expect(400)
    }
  })

  // An identifier is one whatever the case of its letters; the database answers it in lowercase.
  it('is placed of a cart named in capitals as of the same cart named in small letters', async () => {
    const s = await shop()
    const workshop = await addAddOn(s.t.id, s.edition, { amountMinor: 4000 })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: 5 })
    await offerWith(s.t.id, s.edition, s.standard, { addOnIds: [workshop], itemIds: [pin.id] })
    const cart = {
      ticket: { ticketTypeId: s.standard.toUpperCase() },
      addOnIds: [workshop.toUpperCase()],
      items: [{ variantId: pin.variantId.toUpperCase(), quantity: 1 }],
    }

    await s.place({ cart, expectedTotalMinor: 19000 }).expect(201)

    const lines = await storedRows('order_lines', s.t.id)
    expect(lines.map((line) => line.kind).sort()).toEqual(['add_on', 'merchandise', 'ticket'])
  })

  // Nobody has to be named: the address is all an order needs of its buyer.
  it('is placed with no name of the ticket holder, left out or blank', async () => {
    const s = await shop()

    await s.place({ holderName: undefined }).expect(201)
    await s.place({ holderName: '   ' }).expect(201)

    expect(await s.orders()).toMatchObject([{ holder_name: '' }, { holder_name: '' }])
    await s.place({ holderName: 'n'.repeat(201) }).expect(400)
  })

  // docs/specs/0033-ticket-type-notice.md, N7 and N8: the notice informs and blocks nothing.
  it('is placed for a ticket type with a notice as for one without, and a change of it keeps the order', async () => {
    const s = await shop({
      notice: 'Wait if you submitted a programme item.',
      noticeKind: 'caution',
    })

    await s.place().expect(201)
    const before = await s.orders()
    expect(before).toHaveLength(1)
    await request(app.getHttpServer())
      .patch(`/editions/${s.edition}/ticket-types/${s.standard}`)
      .use(session(s.t.head.token))
      .set('X-Tenant-Slug', s.t.slug)
      .send({ notice: '', noticeKind: 'info' })
      .expect(200)

    expect(await s.orders()).toEqual(before)
  })

  it('has a number of its own each time', async () => {
    const s = await shop()
    const numbers = new Set<string>()

    for (const email of ['a@example.test', 'b@example.test', 'c@example.test']) {
      numbers.add(placed(await s.place({ email, emailConfirmation: email }).expect(201)).number)
    }

    expect(numbers.size).toBe(3)
  })
})

describe('what the shop displays, broken through the API alone', () => {
  const nothingPlaced = async (s: Shop) => expect(await s.orders()).toEqual([])

  it('places nothing outside the sale window, nor of a hidden ticket type', async () => {
    const later = await shop({ saleStartsAt: ahead(60) })
    const res = await later.place().expect(409)
    expect(res.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'ticket-type', id: later.standard },
    })
    await nothingPlaced(later)

    const hidden = await shop({ hidden: true })
    await hidden.place().expect(409)
    await nothingPlaced(hidden)
  })

  it('places nothing for an age band the ticket type does not allow', async () => {
    const s = await shop({ ageBands: ['adult'] })

    const res = await s.place({ ageBand: 'child' }).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'ageBand' } })
    await s.place({ ageBand: null }).expect(400)
    await nothingPlaced(s)
  })

  it('places nothing of a hidden product, a variant that does not exist or more than an order may take', async () => {
    const s = await shop()
    const pin = await addMerchandiseItem(s.t.id, s.edition, { name: 'Pin', stock: 50 })
    const gone = await addMerchandiseItem(s.t.id, s.edition, { name: 'Gone', hidden: true })
    const other = await addMerchandiseItem(s.t.id, s.edition, { name: 'Not offered' })
    const room = await addAddOn(s.t.id, s.edition, { hidden: true })
    await offerWith(s.t.id, s.edition, s.standard, {
      addOnIds: [room],
      itemIds: [pin.id, gone.id],
    })
    const withItems = (variantId: string, quantity: number) => ({
      cart: { ticket: { ticketTypeId: s.standard }, items: [{ variantId, quantity }] },
      expectedTotalMinor: 10000 + quantity * 5000,
    })

    for (const body of [
      withItems(gone.variantId, 1),
      withItems(other.variantId, 1),
      // The item's limit an order is five.
      withItems(pin.variantId, 6),
      withItems('0198c1a0-0000-7000-8000-000000000001', 1),
      { cart: { ticket: { ticketTypeId: s.standard }, addOnIds: [room] } },
    ]) {
      const res = await s.place(body).expect(409)
      expect(res.body).toMatchObject({ code: 'order.unavailable' })
    }
    await nothingPlaced(s)
    await s.place(withItems(pin.variantId, 5)).expect(201)
  })

  it('places nothing without an answer to a required field, or with an answer to a field of another edition', async () => {
    const s = await shop()
    const other = await shop()
    await addCustomField(s.t.id, s.edition, { label: 'City', isRequired: true })
    const theirs = await addCustomField(other.t.id, other.edition)

    const missing = await s.place().expect(400)
    expect(missing.body).toMatchObject({ params: { field: 'customFieldAnswers' } })
    await s.place({ customFieldAnswers: [{ fieldId: theirs, answer: 'x' }] }).expect(400)
    await nothingPlaced(s)
  })

  it('places nothing without every required consent, naming the one that is missing', async () => {
    const s = await shop()
    const terms = await addConsent(s.t.id, s.edition, { text: 'Terms' })
    const news = await addConsent(s.t.id, s.edition, { text: 'News', isRequired: false })

    const accepted = (consentId: string) => ({ consentId, documentVersionId: null })

    const res = await s.place({ consents: [accepted(news)] }).expect(422)
    expect(res.body).toMatchObject({ code: 'order.consent-missing', params: { consent: terms } })

    // The provider's own consent is required too while there is something to pay.
    const provider = await s
      .place({ consents: [accepted(terms)], providerConsentAccepted: false })
      .expect(422)
    expect(provider.body).toMatchObject({
      code: 'order.consent-missing',
      params: { consent: 'provider' },
    })
    // A consent named twice, or one the edition does not ask for, is no order of the page.
    await s.place({ consents: [accepted(terms), accepted(terms)] }).expect(400)
    await s.place({ consents: [accepted(terms), accepted(s.standard)] }).expect(400)
    await nothingPlaced(s)
    await s.place({ consents: [accepted(terms)] }).expect(201)
  })

  // An order attests what its buyer was shown: a consent comes with the version of its document
  // that was on the page, and one that is no longer the newest is accepted again first.
  it('places nothing with a consent whose document changed since the buyer was shown it', async () => {
    const s = await shop()
    const terms = await addConsent(s.t.id, s.edition, { documentId: s.ready.terms.id })
    const news = await addConsent(s.t.id, s.edition, { text: 'News', isRequired: false })
    const offer = (await request(app.getHttpServer()).get(s.path.replace(/\/orders$/, '')))
      .body as Offer
    const shown = offer.consents.map((consent) => ({
      consentId: consent.id,
      documentVersionId: consent.documentVersionId,
    }))
    expect(shown).toEqual([
      { consentId: terms, documentVersionId: s.ready.terms.versionIds[0] },
      { consentId: news, documentVersionId: null },
    ])
    // The org publishes a new version while the buyer is at the checkout.
    const newer = await addDocumentVersion(s.t.id, s.edition, s.ready.terms.id)

    const res = await s.place({ consents: shown }).expect(409)
    expect(res.body).toMatchObject({ code: 'order.consent-changed', params: { consent: terms } })
    // Nor with a version the consent never had: none for one that links a document, one for a
    // consent that links none.
    const none = await s.place({ consents: [{ consentId: terms, documentVersionId: null }] })
    expect(none.status).toBe(409)
    expect(none.body).toMatchObject({ code: 'order.consent-changed', params: { consent: terms } })
    const foreign = await s.place({
      consents: [
        { consentId: terms, documentVersionId: newer },
        { consentId: news, documentVersionId: s.ready.privacy.versionIds[0] },
      ],
    })
    expect(foreign.status).toBe(409)
    expect(foreign.body).toMatchObject({ code: 'order.consent-changed', params: { consent: news } })
    await nothingPlaced(s)
    expect(await storedRows('order_consents', s.t.id)).toEqual([])

    // Shown the new version, the buyer accepts it, and the order keeps that one.
    await s
      .place({
        consents: [
          { consentId: terms, documentVersionId: newer },
          { consentId: news, documentVersionId: null },
        ],
      })
      .expect(201)
    const kept = await storedRows('order_consents', s.t.id)
    expect(kept.map((row) => [row.consent_id, row.document_version_id])).toEqual(
      expect.arrayContaining([
        [terms, newer],
        [news, null],
      ]),
    )
    expect(kept).toHaveLength(2)
  })

  it('places nothing for a teen until the guardian’s consent on paper is acknowledged', async () => {
    const s = await shop()

    const res = await s.place({ ageBand: 'teen' }).expect(422)
    expect(res.body).toMatchObject({
      code: 'order.consent-missing',
      params: { consent: 'guardian' },
    })
    await nothingPlaced(s)

    await s.place({ ageBand: 'teen', guardianConsentAcknowledged: true }).expect(201)
    const [order] = await s.orders()
    expect(moment(order!.guardian_consent_acknowledged_at)).toBeGreaterThan(Date.now() - MINUTE)
  })

  it('places nothing with a failed bot check, and says so', async () => {
    const s = await shop()

    const res = await s.place({ botCheckToken: 'not-the-token' }).expect(403)

    expect(res.body).toMatchObject({ code: 'bot-check.failed' })
    await nothingPlaced(s)
  })

  // docs/adr/0190-check-for-bots-with-a-proof-of-work-the-api-issues.md: the check production runs.
  it('places an order with a challenge the API issued and the buyer solved, once', async () => {
    const s = await shop()
    const solved = async () => {
      const res = await request(app.getHttpServer())
        .post('/public/bot-check/challenges')
        .expect(200)
      const challenge = botCheckChallengeSchema.parse(res.body)
      for (let number = 0; number <= challenge.maxNumber; number++) {
        const digest = createHash('sha256').update(`${challenge.salt}${number}`).digest('hex')
        if (digest === challenge.challenge) return botCheckToken(challenge, number)
      }
      throw new Error('unsolved')
    }
    const token = await solved()

    await s.place({ botCheckToken: token }).expect(201)
    // A solution is spent by the order it placed: another order needs another challenge.
    const again = await s.place({ botCheckToken: token, placementKey: randomUUID() }).expect(403)
    expect(again.body).toMatchObject({ code: 'bot-check.failed' })
    await s.place({ botCheckToken: await solved(), placementKey: randomUUID() }).expect(201)
    expect(await s.orders()).toHaveLength(2)
  })

  it('places nothing under two emails that differ, or one the provider cannot take', async () => {
    const s = await shop()
    await s.place({ emailConfirmation: 'other@example.test' }).expect(400)

    // The fake provider takes fifty characters, as a real one has a limit of its own.
    const long = `${'a'.repeat(39)}@example.test`
    const res = await s.place({ email: long, emailConfirmation: long }).expect(422)
    expect(res.body).toMatchObject({ code: 'order.email-refused' })
    await nothingPlaced(s)
  })

  it('refuses an email the provider cannot take also when there is nothing to pay', async () => {
    const s = await shop({ amountMinor: 0 })
    const long = `${'a'.repeat(39)}@example.test`
    const account = await createAccount({}, { email: long })
    const buyer = { ...account, token: await signIn(long) }

    const res = await s.placeAs(buyer, { expectedTotalMinor: 0 })

    expect(res.status).toBe(422)
    expect(res.body).toMatchObject({ code: 'order.email-refused' })
  })

  it('places nothing in a closed shop, an unpublished edition or a suspended convention', async () => {
    const s = await shop()
    await setPublished(s.edition, false)
    await s.place().expect(404)
    await setPublished(s.edition, true)

    const closed = await tenantWithHead()
    const edition = await addEdition(closed.id)
    await setPublished(edition, true)
    const type = await addTicketType(closed.id, edition)
    const editions = await request(app.getHttpServer()).get(
      `/public/tenants/${closed.slug}/editions`,
    )
    const res = await request(app.getHttpServer())
      .post(
        `/public/tenants/${closed.slug}/editions/${(editions.body as { slug: string }[])[0]!.slug}/shop/orders`,
      )
      .send(s.order({ cart: { ticket: { ticketTypeId: type } } }))
      .expect(409)
    expect(res.body).toMatchObject({ code: 'shop.closed' })

    await suspend(s.t.id)
    await s.place().expect(404)
    await nothingPlaced(s)
  })
})

describe('the total of an order', () => {
  it('that differs from the one the buyer saw places nothing, and tells the new one', async () => {
    const s = await shop()

    const res = await s.place({ expectedTotalMinor: 9000 }).expect(409)

    expect(res.body).toMatchObject({ code: 'order.total-changed', params: { totalMinor: 10000 } })
    expect(await s.orders()).toEqual([])
  })

  // The prices an org may set and the quantities a cart may hold come to more than an order
  // keeps of an amount. Such an order is refused by its total, before anything is written.
  it('above the most an order comes to places nothing and prices nothing, and says so', async () => {
    const s = await shop()
    const statue = await addMerchandiseItem(s.t.id, s.edition, { name: 'Statue', stock: 100 })
    await setColumn('merchandise_items', statue.id, 'amount_minor', MAX_AMOUNT_MINOR)
    await setColumn('merchandise_items', statue.id, 'per_order_limit', 100)
    await offerWith(s.t.id, s.edition, s.standard, { itemIds: [statue.id] })
    const of = (quantity: number) => ({
      cart: {
        ticket: { ticketTypeId: s.standard },
        items: [{ variantId: statue.variantId, quantity }],
      },
      expectedTotalMinor: 10000 + quantity * MAX_AMOUNT_MINOR,
    })
    expect(of(22).expectedTotalMinor).toBeGreaterThan(MAX_ORDER_TOTAL_MINOR)

    const res = await s.place(of(22)).expect(409)

    expect(res.body).toMatchObject({ code: 'order.total-too-high' })
    const quoted = await request(app.getHttpServer())
      .post(`/public/tenants/${s.t.slug}/editions/${s.slug}/shop/quote`)
      .send(of(22).cart)
      .expect(409)
    expect(quoted.body).toMatchObject({ code: 'order.total-too-high' })
    expect(await s.orders()).toEqual([])
    // One fewer comes to less, and is placed.
    await s.place(of(21)).expect(201)
    expect(await s.orders()).toMatchObject([{ total_minor: of(21).expectedTotalMinor }])
  })

  it('rests on a tier for thirty minutes after its end, and no longer', async () => {
    const tiers = (ended: number) => [
      { amountMinor: 8000, startsAt: ago(1000), endsAt: ago(ended) },
      { amountMinor: 10000, startsAt: ago(ended), endsAt: ahead(1000) },
    ]
    const recent = await shop({ tiers: tiers(29) })
    const old = await shop({ tiers: tiers(31) })

    // The buyer saw the price of the tier that ended 29 minutes ago: the order is placed at it.
    await recent.place({ expectedTotalMinor: 8000 }).expect(201)
    expect(await recent.orders()).toMatchObject([{ total_minor: 8000 }])
    expect(await storedRows('order_lines', recent.t.id)).toMatchObject([{ amount_minor: 8000 }])
    // A buyer who saw the price in force pays that.
    await recent.place({ email: 'b@example.test', emailConfirmation: 'b@example.test' }).expect(201)

    const late = await old.place({ expectedTotalMinor: 8000 }).expect(409)
    expect(late.body).toMatchObject({ code: 'order.total-changed', params: { totalMinor: 10000 } })
    expect(await old.orders()).toEqual([])
  })

  it('rests on a sale window for thirty minutes after its end, and then the sale is closed', async () => {
    const window = (ended: number) => ({ saleStartsAt: ago(1000), saleEndsAt: ago(ended) })
    const recent = await shop(window(29))
    const old = await shop(window(31))

    await recent.place().expect(201)

    const late = await old.place().expect(409)
    expect(late.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'ticket-type', id: old.standard },
    })
  })

  // The thirty minutes are of a price, not of a pre-order: merchandise sells as it stands now.
  it('does not carry a pre-order past its deadline', async () => {
    const s = await shop({
      tiers: [
        { amountMinor: 8000, startsAt: ago(1000), endsAt: ago(10) },
        { amountMinor: 10000, startsAt: ago(10), endsAt: ahead(1000) },
      ],
    })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: null })
    await offerWith(s.t.id, s.edition, s.standard, { itemIds: [pin.id] })
    await setCatalogSettings(s.t.id, s.edition, { merchPreorderDeadline: ago(10) })

    const res = await s
      .place({
        cart: {
          ticket: { ticketTypeId: s.standard },
          items: [{ variantId: pin.variantId, quantity: 1 }],
        },
        expectedTotalMinor: 13000,
      })
      .expect(409)

    expect(res.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'variant', id: pin.variantId },
    })
  })
})

describe('the limits of what is sold', () => {
  it('hold against orders placed one after another', async () => {
    const s = await shop({ capacity: 1 })
    const workshop = await addAddOn(s.t.id, s.edition, { kind: 'limited', capacity: 1 })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: 2 })
    const wide = await addTicketType(s.t.id, s.edition, { name: 'Wide' })
    await offerWith(s.t.id, s.edition, wide, { addOnIds: [workshop], itemIds: [pin.id] })
    const second = (changes: Row) => ({
      email: 'b@example.test',
      emailConfirmation: 'b@example.test',
      ...changes,
    })

    await s.place().expect(201)
    const ticket = await s.place(second({})).expect(409)
    expect(ticket.body).toMatchObject({ params: { kind: 'ticket-type', id: s.standard } })

    const withAddOn = { cart: { ticket: { ticketTypeId: wide }, addOnIds: [workshop] } }
    await s.place(withAddOn).expect(201)
    const addOn = await s.place(second(withAddOn)).expect(409)
    expect(addOn.body).toMatchObject({ params: { kind: 'add-on', id: workshop } })

    const withPins = (quantity: number) => ({
      cart: { ticket: { ticketTypeId: wide }, items: [{ variantId: pin.variantId, quantity }] },
      expectedTotalMinor: 10000 + quantity * 5000,
      email: 'c@example.test',
      emailConfirmation: 'c@example.test',
    })
    await s.place(withPins(2)).expect(201)
    const variant = await s.place(second(withPins(1))).expect(409)
    expect(variant.body).toMatchObject({ params: { kind: 'variant', id: pin.variantId } })
  })

  it.each([
    ['ticket', {}],
    ['place of an add-on', { addOn: true }],
    ['variant', { variant: true }],
  ])('sell the last %s once to orders placed at the same moment', async (_, taken) => {
    const s = await shop('addOn' in taken || 'variant' in taken ? {} : { capacity: 1 })
    const workshop = await addAddOn(s.t.id, s.edition, { kind: 'limited', capacity: 1 })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: 1 })
    await offerWith(s.t.id, s.edition, s.standard, { addOnIds: [workshop], itemIds: [pin.id] })
    const body = (email: string) => ({
      email,
      emailConfirmation: email,
      cart: {
        ticket: { ticketTypeId: s.standard },
        ...('addOn' in taken && { addOnIds: [workshop] }),
        ...('variant' in taken && { items: [{ variantId: pin.variantId, quantity: 1 }] }),
      },
      expectedTotalMinor: 'variant' in taken ? 15000 : 10000,
    })
    const buyers = Array.from({ length: 6 }, (_, n) => `buyer-${n}@example.test`)

    const answers = await Promise.all(buyers.map((email) => s.place(body(email))))

    expect(answers.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409, 409])
    expect(await s.orders()).toHaveLength(1)
  })

  // The last variant a merch-only shop sold: the next buyer returns to the Merch step for it.
  it('name the variant that ran out also when merchandise alone has nothing else left', async () => {
    const s = await shop()
    const pin = await addMerchandiseItem(s.t.id, s.edition, { stock: 1 })
    await setCatalogSettings(s.t.id, s.edition, { merchOnlyEnabled: true })
    const alone = (email: string) => ({
      cart: { ticket: null, items: [{ variantId: pin.variantId, quantity: 1 }] },
      ageBand: null,
      expectedTotalMinor: 5000,
      email,
      emailConfirmation: email,
    })

    await s.place(alone('a@example.test')).expect(201)
    const res = await s.place(alone('b@example.test')).expect(409)

    expect(res.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'variant', id: pin.variantId },
    })
  })

  it('count what an order holds, and no longer what an expired one held', async () => {
    const s = await shop({ capacity: 1 })
    const held = await addOrder(s.t.id, s.edition, { ticketTypeId: s.standard })

    await s.place().expect(409)
    await setColumn('orders', held.id, 'holds', false)
    await s.place().expect(201)
  })

  it('let one email hold three orders awaiting payment in an edition, and no fourth', async () => {
    const s = await shop()
    for (let n = 0; n < MAX_UNPAID_ORDERS; n += 1) await s.place().expect(201)

    const res = await s.place().expect(409)
    expect(res.body).toMatchObject({ code: 'order.too-many-unpaid' })
    // Another email places its own, and so does the first once one of its orders is paid.
    await s.place({ email: 'b@example.test', emailConfirmation: 'b@example.test' }).expect(201)
    const [first] = await s.orders()
    await setColumn('orders', String(first!.id), 'status', 'paid')
    await s.place().expect(201)
  })

  // Carts that share no ticket type wait for nothing of each other's stock or capacity.
  it('let one email hold no fourth order awaiting payment placed at the same moment', async () => {
    const s = await shop()
    const types = [s.standard]
    for (const name of ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth']) {
      types.push(await addTicketType(s.t.id, s.edition, { name }))
    }

    const answers = await Promise.all(
      types.map((ticketTypeId) => s.place({ cart: { ticket: { ticketTypeId } } })),
    )

    expect(answers.map((res) => res.status).sort()).toEqual([201, 201, 201, 409, 409, 409])
    expect(await s.orders()).toHaveLength(MAX_UNPAID_ORDERS)
  })
})

// A buyer's browser draws a key with its checkout and sends it with every try to place it. The
// answer to a try may never arrive: the same checkout sent again places no second order.
describe('a checkout sent again with its placement key', () => {
  const hashed = (secret: string) => createHash('sha256').update(secret).digest('hex')
  const result = (s: Shop, orderId: string, token: string) =>
    request(app.getHttpServer())
      .get(`/public/tenants/${s.t.slug}/orders/${orderId}/result`)
      .set(RESULT_TOKEN_HEADER, token)

  it('with nothing to pay leaves one paid order, one QR code and one confirmation', async () => {
    const s = await shop({ amountMinor: 0 })
    const buyer = await member()
    const free = { expectedTotalMinor: 0, placementKey: randomUUID() }

    const first = placed(await s.placeAs(buyer, free).expect(201))
    const again = placed(await s.placeAs(buyer, free).expect(201))

    expect(again).toEqual({ ...first, resultToken: expect.any(String) as string })
    expect(again).toMatchObject({ status: 'paid', totalMinor: 0 })
    expect(await s.orders()).toHaveLength(1)
    expect(await storedRows('order_qr_codes', s.t.id)).toHaveLength(1)
    expect(await storedRows('order_emails', s.t.id)).toHaveLength(1)
  })

  it('answers with the order it placed and a new result token in place of the first', async () => {
    const s = await shop()
    const placementKey = randomUUID()

    const first = placed(await s.place({ placementKey }).expect(201))
    const again = placed(await s.place({ placementKey }).expect(201))

    expect(again).toMatchObject({
      orderId: first.orderId,
      number: first.number,
      status: 'awaiting-payment',
      totalMinor: 10000,
    })
    expect(again.resultToken).not.toBe(first.resultToken)
    // The key is the buyer's secret, as the token is: neither is stored as it is.
    const [order] = await s.orders()
    expect(order).toMatchObject({ result_token_hash: hashed(again.resultToken) })
    expect(String(order!.placement_key_hash)).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(order)).not.toContain(placementKey)
    await result(s, first.orderId, first.resultToken).expect(404)
    await result(s, first.orderId, again.resultToken).expect(200)
    expect(await s.orders()).toHaveLength(1)
  })

  it('spends no second use of its discount code and none of the three orders awaiting payment', async () => {
    const s = await shop()
    const { code } = await addDiscountCode(s.t.id, s.edition, {
      usageLimit: 1,
      ticketTypeIds: [s.standard],
    })
    const coded = { discountCode: code, expectedTotalMinor: 9000, placementKey: randomUUID() }
    const first = placed(await s.place(coded).expect(201))
    // The code is used up, and the address holds as many orders awaiting payment as it may.
    for (let n = 1; n < MAX_UNPAID_ORDERS; n += 1) await s.place().expect(201)
    // Another checkout with the code is told of the code, which is judged before the orders
    // awaiting payment.
    const other = await s.place({ ...coded, placementKey: randomUUID() }).expect(409)
    expect(other.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'discount-code' },
    })

    const again = placed(await s.place(coded).expect(201))

    expect(again.orderId).toBe(first.orderId)
    expect(await s.orders()).toHaveLength(MAX_UNPAID_ORDERS)
  })

  it('is told of a discount code used up before a ticket type sold out', async () => {
    const s = await shop({ capacity: 1 })
    const { code } = await addDiscountCode(s.t.id, s.edition, {
      usageLimit: 1,
      ticketTypeIds: [s.standard],
    })
    const next = { email: 'next@example.test', emailConfirmation: 'next@example.test' }
    await s.place({ discountCode: code, expectedTotalMinor: 9000 }).expect(201)

    const coded = await s.place({ ...next, discountCode: code, expectedTotalMinor: 9000 })
    const plain = await s.place(next)

    // Both refuse the order; the code is judged first, as it is read before the cart is priced.
    expect(coded.status).toBe(409)
    expect(coded.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'discount-code' },
    })
    expect(plain.status).toBe(409)
    expect(plain.body).toMatchObject({ code: 'order.unavailable', params: { id: s.standard } })
  })

  // The first to come places the order; the others wait for it and answer with it, whatever the
  // order took: the last place of the ticket type is not sold out to them.
  it('places one order when it is sent several times at the same moment', async () => {
    const s = await shop({ amountMinor: 0, capacity: 1 })
    const buyer = await member()
    const free = { expectedTotalMinor: 0, placementKey: randomUUID() }

    const answers = await Promise.all([
      s.placeAs(buyer, free),
      s.placeAs(buyer, free),
      s.placeAs(buyer, free),
    ])

    expect(answers.map((res) => res.status)).toEqual([201, 201, 201])
    expect(new Set(answers.map((res) => placed(res).orderId)).size).toBe(1)
    expect(await s.orders()).toHaveLength(1)
    expect(await storedRows('order_qr_codes', s.t.id)).toHaveLength(1)
    expect(await storedRows('order_emails', s.t.id)).toHaveLength(1)
  })

  it('places one visitor’s order when it is sent several times at the same moment', async () => {
    const s = await shop({ capacity: 1 })
    const priced = { placementKey: randomUUID() }

    const answers = await Promise.all([s.place(priced), s.place(priced), s.place(priced)])

    expect(answers.map((res) => res.status)).toEqual([201, 201, 201])
    expect(new Set(answers.map((res) => placed(res).orderId)).size).toBe(1)
    expect(await s.orders()).toMatchObject([{ status: 'awaiting-payment' }])
  })

  it('is refused under another address than its order is under, and told nothing of that order', async () => {
    const s = await shop()
    const placementKey = randomUUID()
    await s.place({ placementKey }).expect(201)

    const res = await s
      .place({ placementKey, email: 'b@example.test', emailConfirmation: 'b@example.test' })
      .expect(400)

    expect(res.body).toEqual({
      code: 'request.invalid',
      message: expect.any(String) as string,
      params: { field: 'placementKey' },
    })
    expect(await s.orders()).toHaveLength(1)
  })

  // An order is placed at the total its buyer saw: a key never answers a checkout that came to
  // another total since with the order it placed before.
  it('is refused once the checkout comes to another total than its order was placed at', async () => {
    const s = await shop({ supporterPrices: [25000] })
    const placementKey = randomUUID()
    await s.place({ placementKey }).expect(201)

    const res = await s
      .place({
        placementKey,
        cart: { ticket: { ticketTypeId: s.standard, supporterPriceMinor: 25000 } },
        expectedTotalMinor: 25000,
      })
      .expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'placementKey' } })
    expect(await s.orders()).toHaveLength(1)
  })

  it.each(['expired', 'canceled', 'declined', 'needs-review'])(
    'is refused once its order is %s: the answer of a placed order is not that order’s any more',
    async (status) => {
      const s = await shop()
      const placementKey = randomUUID()
      const first = placed(await s.place({ placementKey }).expect(201))
      await setColumn('orders', first.orderId, 'status', status)

      const res = await s.place({ placementKey }).expect(400)

      expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'placementKey' } })
      expect(await s.orders()).toHaveLength(1)
    },
  )

  it('answers with its order paid since as a paid one', async () => {
    const s = await shop()
    const placementKey = randomUUID()
    const first = placed(await s.place({ placementKey }).expect(201))
    await setColumn('orders', first.orderId, 'status', 'paid')

    const again = placed(await s.place({ placementKey }).expect(201))

    expect(again).toMatchObject({ orderId: first.orderId, status: 'paid' })
  })

  it('places an order of its own with another key, with none, and in another edition', async () => {
    const [s, other] = [await shop(), await shop()]
    const placementKey = randomUUID()
    await s.place({ placementKey }).expect(201)

    await s.place({ placementKey: randomUUID() }).expect(201)
    await s.place().expect(201)
    await other
      .place({ placementKey, cart: { ticket: { ticketTypeId: other.standard } } })
      .expect(201)

    expect(await s.orders()).toHaveLength(3)
    expect(await other.orders()).toHaveLength(1)
  })

  it('takes no key that is not a random identifier', async () => {
    const s = await shop()

    await s.place({ placementKey: 'again' }).expect(400)
    await s.place({ placementKey: '' }).expect(400)

    expect(await s.orders()).toEqual([])
  })
})

describe('an order placed by an account', () => {
  const asAccount = (s: Shop, who: Member, body: Row, edition = s.edition, slug = s.t.slug) =>
    request(app.getHttpServer())
      .post(`/editions/${edition}/shop/orders`)
      .use(session(who.token))
      .set('X-Tenant-Slug', slug)
      .send(body)
  /** The order as an account sends it: with no email, which is the account's own. */
  const body = (s: Shop, changes: Row = {}) =>
    Object.fromEntries(Object.entries(s.order(changes)).filter(([key]) => !key.startsWith('email')))

  it('is under the account’s own email and attached to the account, with no place in the team', async () => {
    const s = await shop()
    const buyer = await member()

    const res = await asAccount(s, buyer, body(s)).expect(201)

    expect(placed(res)).toMatchObject({ status: 'awaiting-payment' })
    expect(await s.orders()).toMatchObject([{ email: buyer.email.toLowerCase() }])
    expect(await storedRows('order_accounts', s.t.id)).toMatchObject([
      { order_id: placed(res).orderId, account_id: buyer.id },
    ])
  })

  it('takes no email of its own choosing, and needs a session', async () => {
    const s = await shop()
    const buyer = await member()

    await asAccount(s, buyer, s.order()).expect(400)
    await request(app.getHttpServer())
      .post(`/editions/${s.edition}/shop/orders`)
      .set('X-Tenant-Slug', s.t.slug)
      .send(body(s))
      .expect(401)
    expect(await s.orders()).toEqual([])
  })

  it('is refused as a visitor’s is: the bot check, the total and what ran out', async () => {
    const s = await shop({ capacity: 1 })
    const buyer = await member()

    const robot = await asAccount(s, buyer, body(s, { botCheckToken: 'no' })).expect(403)
    expect(robot.body).toMatchObject({ code: 'bot-check.failed' })
    const total = await asAccount(s, buyer, body(s, { expectedTotalMinor: 1 })).expect(409)
    expect(total.body).toMatchObject({ code: 'order.total-changed' })
    await addOrder(s.t.id, s.edition, { ticketTypeId: s.standard })
    const gone = await asAccount(s, buyer, body(s)).expect(409)
    expect(gone.body).toMatchObject({ code: 'order.unavailable' })
    expect(await storedRows('order_accounts', s.t.id)).toEqual([])
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, U1: the orgs see a closed shop
  // and an unpublished edition, and order in neither, the head included.
  it('places nothing and prices nothing for the head in a closed shop or an unpublished edition', async () => {
    const s = await shop()
    const quote = () =>
      request(app.getHttpServer())
        .post(`/editions/${s.edition}/shop/quote`)
        .use(session(s.t.head.token))
        .set('X-Tenant-Slug', s.t.slug)
        .send(s.order().cart)

    await closeShop(s.edition)
    const closed = await asAccount(s, s.t.head, body(s)).expect(409)
    expect(closed.body).toMatchObject({ code: 'shop.closed' })
    expect((await quote().expect(409)).body).toMatchObject({ code: 'shop.closed' })

    await openShop(s.t.id, s.edition)
    await setPublished(s.edition, false)
    await asAccount(s, s.t.head, body(s)).expect(404)
    await quote().expect(404)
    expect(await s.orders()).toEqual([])
  })

  it('finds no edition of another convention, and none that is not published', async () => {
    const [s, other] = [await shop(), await shop()]
    const buyer = await member()

    await asAccount(s, buyer, body(s), other.edition).expect(404)
    await setPublished(s.edition, false)
    await asAccount(s, buyer, body(s)).expect(404)
    expect(await other.orders()).toEqual([])
  })

  // Checkout answers alike for any email: it never tells whether an email has an account.
  it('is not told from a visitor’s under the same email', async () => {
    const s = await shop()
    const known = await member()

    const res = await s.place({ email: known.email, emailConfirmation: known.email }).expect(201)

    expect(Object.keys(placed(res)).sort()).toEqual([
      'number',
      'orderId',
      'resultToken',
      'status',
      'totalMinor',
    ])
    // Not attached yet: an unpaid order under an email proves nothing of who placed it.
    expect(await storedRows('order_accounts', s.t.id)).toEqual([])
  })

  // Whoever knows an address places a visitor's orders under it. They fill the three of a
  // visitor under that address, and never those of the account whose address it is.
  it('holds three orders awaiting payment of its own, whatever visitors placed under its email', async () => {
    const s = await shop()
    const [known, other] = [await member(), await member()]
    const theirs = { email: known.email, emailConfirmation: known.email }
    for (let n = 0; n < MAX_UNPAID_ORDERS; n += 1) await s.place(theirs).expect(201)
    const visitor = await s.place(theirs).expect(409)
    expect(visitor.body).toMatchObject({ code: 'order.too-many-unpaid' })

    for (let n = 0; n < MAX_UNPAID_ORDERS; n += 1) await asAccount(s, known, body(s)).expect(201)

    const fourth = await asAccount(s, known, body(s)).expect(409)
    expect(fourth.body).toMatchObject({ code: 'order.too-many-unpaid', params: { limit: 3 } })
    // Another account places its own, and so does the first once one of its orders is paid.
    await asAccount(s, other, body(s)).expect(201)
    const attached = await storedRows('order_accounts', s.t.id)
    const own = attached.find((row) => row.account_id === known.id)!
    await setColumn('orders', String(own.order_id), 'status', 'paid')
    await asAccount(s, known, body(s)).expect(201)
  })

  it('leaves a visitor under its email the three orders of the address', async () => {
    const s = await shop()
    const known = await member()
    for (let n = 0; n < MAX_UNPAID_ORDERS; n += 1) await asAccount(s, known, body(s)).expect(201)
    const theirs = { email: known.email, emailConfirmation: known.email }

    for (let n = 0; n < MAX_UNPAID_ORDERS; n += 1) await s.place(theirs).expect(201)

    // Answered as for any address: nothing tells that this one has an account.
    const fourth = await s.place(theirs).expect(409)
    expect(fourth.body).toMatchObject({ code: 'order.too-many-unpaid', params: { limit: 3 } })
    expect(await storedRows('order_accounts', s.t.id)).toHaveLength(MAX_UNPAID_ORDERS)
  })

  it('is answered again to the account that placed it, with the key of its checkout', async () => {
    const s = await shop()
    const buyer = await member()
    const placementKey = randomUUID()

    const first = placed(await asAccount(s, buyer, body(s, { placementKey })).expect(201))
    const again = placed(await asAccount(s, buyer, body(s, { placementKey })).expect(201))

    expect(again).toMatchObject({ orderId: first.orderId, number: first.number })
    expect(again.resultToken).not.toBe(first.resultToken)
    expect(await s.orders()).toHaveLength(1)
    expect(await storedRows('order_accounts', s.t.id)).toHaveLength(1)
  })

  // A key is its buyer's: the one an account placed an order with answers that account alone.
  // Anyone else who sends it places an order of their own, and learns nothing of the account's.
  it('is answered to nobody else who sends its key: a visitor under its email, another account', async () => {
    const s = await shop()
    const [buyer, other] = [await member(), await member()]
    const placementKey = randomUUID()
    const first = placed(await asAccount(s, buyer, body(s, { placementKey })).expect(201))

    const visitor = placed(
      await s
        .place({ placementKey, email: buyer.email, emailConfirmation: buyer.email })
        .expect(201),
    )
    const theirs = placed(await asAccount(s, other, body(s, { placementKey })).expect(201))

    expect(new Set([first.orderId, visitor.orderId, theirs.orderId]).size).toBe(3)
    // And each of the three is answered again to the one who placed it.
    const again = placed(
      await s
        .place({ placementKey, email: buyer.email, emailConfirmation: buyer.email })
        .expect(201),
    )
    expect(again.orderId).toBe(visitor.orderId)
    expect(await s.orders()).toHaveLength(3)
  })

  // An order an org moved to another address has passed to another person.
  it('is not answered again once it is under another address than the account’s', async () => {
    const s = await shop()
    const buyer = await member()
    const placementKey = randomUUID()
    const first = placed(await asAccount(s, buyer, body(s, { placementKey })).expect(201))
    await setColumn('orders', first.orderId, 'email', 'other@example.test')

    const res = await asAccount(s, buyer, body(s, { placementKey })).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'placementKey' } })
    expect(await s.orders()).toHaveLength(1)
  })

  // Carts that share no ticket type wait for nothing of each other's stock or capacity.
  it('holds no fourth order awaiting payment placed at the same moment', async () => {
    const s = await shop()
    const buyer = await member()
    const types = [s.standard]
    for (const name of ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth']) {
      types.push(await addTicketType(s.t.id, s.edition, { name }))
    }

    const answers = await Promise.all(
      types.map((ticketTypeId) =>
        asAccount(s, buyer, body(s, { cart: { ticket: { ticketTypeId } } })),
      ),
    )

    expect(answers.map((res) => res.status).sort()).toEqual([201, 201, 201, 409, 409, 409])
    expect(await s.orders()).toHaveLength(MAX_UNPAID_ORDERS)
  })
})

// docs/PRODUCT.md, Checkout and orders: an account holds at most one free ticket in an edition, a
// ticket at a price of zero or one a discount code takes whole off, so that one account does not
// take every free place.
describe('a free ticket', () => {
  /** A shop selling a ticket at 100.00 and one at a price of zero, with a code of 100%. */
  async function free() {
    const s = await shop()
    const gratis = await addTicketType(s.t.id, s.edition, { name: 'Gratis', amountMinor: 0 })
    await addDiscountCode(s.t.id, s.edition, {
      code: 'guest100',
      percent: 100,
      ticketTypeIds: [s.standard],
    })
    const pin = await addMerchandiseItem(s.t.id, s.edition, { name: 'Pin', stock: 5 })
    await offerWith(s.t.id, s.edition, s.standard, { itemIds: [pin.id] })
    await offerWith(s.t.id, s.edition, gratis, { itemIds: [pin.id] })
    /** An order of the ticket at a price of zero. */
    const gratisOrder = { cart: { ticket: { ticketTypeId: gratis } }, expectedTotalMinor: 0 }
    /** An order of the ticket at 100.00 that the code takes whole off. */
    const codedOrder = { discountCode: 'guest100', expectedTotalMinor: 0 }
    /** The same with a pin at 50.00 beside it, which is left to pay. */
    const codedWithPin = {
      cart: {
        ticket: { ticketTypeId: s.standard },
        items: [{ variantId: pin.variantId, quantity: 1 }],
      },
      discountCode: 'guest100',
      expectedTotalMinor: 5000,
    }
    return { ...s, gratis, pin, gratisOrder, codedOrder, codedWithPin }
  }
  const held = { code: 'order.free-ticket-held' }

  it('is held once an account in an edition, at a price of zero or by a code of 100%', async () => {
    const s = await free()
    const [buyer, other] = [await member(), await member()]

    await s.placeAs(buyer, s.gratisOrder).expect(201)
    const again = await s.placeAs(buyer, s.gratisOrder).expect(409)
    const coded = await s.placeAs(buyer, s.codedOrder).expect(409)

    expect(again.body).toMatchObject(held)
    expect(coded.body).toMatchObject(held)
    expect(await s.orders()).toMatchObject([{ free_ticket: true }])
    // Another account takes its own, and the first still buys a ticket it pays for.
    await s.placeAs(other, s.codedOrder).expect(201)
    await s.placeAs(buyer).expect(201)
    expect((await s.orders()).map((order) => order.free_ticket).sort()).toEqual([false, true, true])
  })

  it('counts while it awaits the payment of merchandise beside it, and no longer once that order ended', async () => {
    const s = await free()
    const buyer = await member()
    const first = await s.placeAs(buyer, s.codedWithPin).expect(201)
    expect(placed(first)).toMatchObject({ status: 'awaiting-payment', totalMinor: 5000 })
    expect(await s.orders()).toMatchObject([{ free_ticket: true }])

    await s.placeAs(buyer, s.gratisOrder).expect(409)
    // An order that needs review still holds its free ticket.
    await setColumn('orders', placed(first).orderId, 'status', 'needs-review')
    await s.placeAs(buyer, s.gratisOrder).expect(409)

    // Each ended order gives its free ticket back: the next one is taken, and then ended alike.
    for (const ended of ['expired', 'declined', 'canceled']) {
      await setColumn('orders', placed(first).orderId, 'status', ended)
      const next = await s.placeAs(buyer, s.gratisOrder).expect(201)
      await s.placeAs(buyer, s.gratisOrder).expect(409)
      await setColumn('orders', placed(next).orderId, 'status', ended)
    }
  })

  it('is not a ticket a code lowers only in part, nor one a code of merchandise leaves at its price', async () => {
    const s = await free()
    const [buyer, other] = [await member(), await member()]
    await addDiscountCode(s.t.id, s.edition, {
      code: 'half',
      percent: 50,
      ticketTypeIds: [s.standard],
    })
    await addDiscountCode(s.t.id, s.edition, {
      code: 'pin100',
      percent: 100,
      itemIds: [s.pin.id],
    })

    await s.placeAs(buyer, { discountCode: 'half', expectedTotalMinor: 5000 }).expect(201)
    await s
      .placeAs(other, { ...s.codedWithPin, discountCode: 'pin100', expectedTotalMinor: 10000 })
      .expect(201)

    expect((await s.orders()).map((order) => order.free_ticket)).toEqual([false, false])
    await s.placeAs(buyer, s.gratisOrder).expect(201)
    await s.placeAs(other, s.gratisOrder).expect(201)
  })

  it('is refused to a visitor also with merchandise to pay beside it, with nothing taken', async () => {
    const s = await free()
    const gratisWithPin = {
      cart: {
        ticket: { ticketTypeId: s.gratis },
        items: [{ variantId: s.pin.variantId, quantity: 1 }],
      },
      expectedTotalMinor: 5000,
    }

    for (const order of [s.codedWithPin, gratisWithPin]) {
      const res = await s.place(order)
      expect([res.status, (res.body as Row).code]).toEqual([403, 'order.account-required'])
    }
    expect(await s.orders()).toEqual([])
  })

  it('is held once an edition: the account takes one in another edition as well', async () => {
    const [here, there] = [await free(), await free()]
    const buyer = await member()
    await here.placeAs(buyer, here.gratisOrder).expect(201)

    await there.placeAs(buyer, there.gratisOrder).expect(201)

    await here.placeAs(buyer, here.gratisOrder).expect(409)
    await there.placeAs(buyer, there.gratisOrder).expect(409)
  })

  it('is held once also when two are placed at the same moment', async () => {
    const s = await free()
    const buyer = await member()

    const answers = await Promise.all([
      s.placeAs(buyer, s.gratisOrder),
      s.placeAs(buyer, s.codedOrder),
      s.placeAs(buyer, s.codedWithPin),
    ])

    expect(answers.map((res) => res.status).sort()).toEqual([201, 409, 409])
    expect(await s.orders()).toHaveLength(1)
  })

  it('is told by the quote, which the portal asks an account for by', async () => {
    const s = await free()
    const quote = (cart: Row, discountCode?: string) =>
      request(app.getHttpServer())
        .post(`/public/tenants/${s.t.slug}/editions/${s.slug}/shop/quote`)
        .send({ ...cart, ...(discountCode && { discountCode }) })
        .expect(200)

    const plain = await quote({ ticket: { ticketTypeId: s.standard } })
    const gratis = await quote(s.gratisOrder.cart)
    const coded = await quote(s.codedWithPin.cart, 'guest100')

    expect(plain.body).toMatchObject({ totalMinor: 10000, freeTicket: false })
    expect(gratis.body).toMatchObject({ totalMinor: 0, freeTicket: true })
    expect(coded.body).toMatchObject({ totalMinor: 5000, freeTicket: true })
  })
})

// docs/specs/0023-test-a-shop-with-a-test-account.md, O1-O2: while a shop tests, the edition's
// orgs with the tickets order in it as buyers do, and every such order is a test order.
describe('a test order', () => {
  /** A shop in test mode, the convention's test account ready, its edition published or not. */
  async function testing(published = true, ticketType: Parameters<typeof shop>[0] = {}) {
    const s = await shop(ticketType)
    if (!published) await setPublished(s.edition, false)
    await connectFake(s.t.id, 'demo-test', 'test')
    await startTesting(s.t.id, s.edition)
    return s
  }
  /** An org of the convention holding the tickets of the edition at `tickets` alone. */
  async function org(s: Shop, access: { tickets?: 'read' | 'write'; editionPage?: 'read' }) {
    const who = await member()
    const id = await addOrg(s.t.id, who)
    await addEditionAccess(s.t.id, id, s.edition, access)
    return who
  }
  const body = (s: Shop, changes: Row = {}) =>
    Object.fromEntries(Object.entries(s.order(changes)).filter(([key]) => !key.startsWith('email')))
  const orderAs = (s: Shop, who: Member, sent: Row) =>
    request(app.getHttpServer())
      .post(`/editions/${s.edition}/shop/orders`)
      .use(session(who.token))
      .set('X-Tenant-Slug', s.t.slug)
      .send(sent)
  const quoteAs = (s: Shop, who: Member) =>
    request(app.getHttpServer())
      .post(`/editions/${s.edition}/shop/quote`)
      .use(session(who.token))
      .set('X-Tenant-Slug', s.t.slug)
      .send(s.order().cart)

  it('is placed and priced by an org with tickets read access, the edition published or not', async () => {
    for (const published of [true, false]) {
      const s = await testing(published)
      const reader = await org(s, { tickets: 'read' })

      expect((await quoteAs(s, reader).expect(200)).body).toMatchObject({ totalMinor: 10000 })
      const res = await orderAs(s, reader, body(s)).expect(201)

      expect(await s.orders()).toMatchObject([
        { id: placed(res).orderId, test: true, email: reader.email.toLowerCase() },
      ])
    }
  })

  it('finds no edition at an address that is no identifier, for an org of the shop as for a buyer', async () => {
    const s = await testing()
    const reader = await org(s, { tickets: 'read' })
    const outsider = await member()
    const at = (who: Member, path: string, sent: Row) =>
      request(app.getHttpServer())
        .post(`/editions/not-an-identifier/shop/${path}`)
        .use(session(who.token))
        .set('X-Tenant-Slug', s.t.slug)
        .send(sent)

    for (const who of [reader, outsider]) {
      const quoted = await at(who, 'quote', s.order().cart).expect(404)
      const ordered = await at(who, 'orders', body(s)).expect(404)
      expect(quoted.body).toMatchObject({ code: 'request.not-found' })
      expect(ordered.body).toMatchObject({ code: 'request.not-found' })
    }
    expect(await s.orders()).toEqual([])
  })

  it('is placed by nobody else: a visitor, an account outside the team, an org without the tickets', async () => {
    const s = await testing()
    const outsider = await member()
    const pageOnly = await org(s, { editionPage: 'read' })

    for (const res of [
      await s.place(),
      await orderAs(s, outsider, body(s)),
      await orderAs(s, pageOnly, body(s)),
      await quoteAs(s, outsider),
    ]) {
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'shop.closed' })
    }
    await setPublished(s.edition, false)
    await orderAs(s, outsider, body(s)).expect(404)
    expect(await s.orders()).toEqual([])
  })

  // docs/ARCHITECTURE.md, Tenant isolation: the tickets of an edition of one convention place no
  // test order in another's, and an expired membership places none.
  it('is placed by no org of another convention, and none whose membership expired', async () => {
    const [s, other] = [await testing(), await testing()]
    const theirs = await org(other, { tickets: 'write' })
    const expired = await member()
    const membership = await addOrg(s.t.id, expired, { expired: true })
    await addEditionAccess(s.t.id, membership, s.edition, { tickets: 'write' })

    // Under its own convention, the other's edition is none of it.
    await request(app.getHttpServer())
      .post(`/editions/${s.edition}/shop/orders`)
      .use(session(theirs.token))
      .set('X-Tenant-Slug', other.t.slug)
      .send(body(s))
      .expect(404)
    for (const res of [await orderAs(s, theirs, body(s)), await orderAs(s, expired, body(s))]) {
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'shop.closed' })
    }
    expect(await s.orders()).toEqual([])
    expect(await other.orders()).toEqual([])
  })

  it('counts in no limit of free tickets', async () => {
    const s = await testing(true, { amountMinor: 0 })
    const reader = await org(s, { tickets: 'read' })
    const free = { expectedTotalMinor: 0, providerConsentAccepted: false }

    await orderAs(s, reader, body(s, free)).expect(201)
    await orderAs(s, reader, body(s, free)).expect(201)

    expect((await s.orders()).map((order) => order.free_ticket)).toEqual([true, true])
  })

  it('counts in no limit of orders awaiting payment, and takes what any order takes', async () => {
    const s = await testing(true, { capacity: MAX_UNPAID_ORDERS + 1 })
    const reader = await org(s, { tickets: 'read' })

    for (let n = 0; n <= MAX_UNPAID_ORDERS; n++) await orderAs(s, reader, body(s)).expect(201)
    const full = await orderAs(s, reader, body(s)).expect(409)

    expect(full.body).toMatchObject({ code: 'order.unavailable' })
    expect(await s.orders()).toHaveLength(MAX_UNPAID_ORDERS + 1)
  })

  it('adds to no order: a test has no "Buy more"', async () => {
    const s = await testing()
    const reader = await org(s, { tickets: 'read' })

    const res = await orderAs(
      s,
      reader,
      body(s, { extendsOrderId: randomUUID(), cart: { ticket: null, addOnIds: [], items: [] } }),
    ).expect(409)

    expect(res.body).toMatchObject({ code: 'order.not-extendable' })
    expect(await s.orders()).toEqual([])
  })

  // O1, O3 and O4: the edition published or not, a test order is paid, shown and opened as any.
  it('is paid, shown, listed and opened by its link in an edition that is not published', async () => {
    const s = await testing(false)
    const reader = await org(s, { tickets: 'read' })
    const order = placed(await orderAs(s, reader, body(s)).expect(201))
    const inTenant = (sent: request.Test) =>
      sent.use(session(reader.token)).set('X-Tenant-Slug', s.t.slug)

    const started = await inTenant(
      request(app.getHttpServer()).post(
        `/editions/${s.edition}/orders/${order.orderId}/payment-attempts`,
      ),
    )
      .set(RESULT_TOKEN_HEADER, order.resultToken)
      .expect(201)
    expect(started.body).toMatchObject({ redirectUrl: expect.any(String) as string })
    const result = await request(app.getHttpServer())
      .get(`/public/tenants/${s.t.slug}/orders/${order.orderId}/result`)
      .set(RESULT_TOKEN_HEADER, order.resultToken)
      .expect(200)
    expect(result.body).toMatchObject({ number: order.number, test: true })
    const mine = await inTenant(request(app.getHttpServer()).get('/orders/mine')).expect(200)
    expect(mine.body).toMatchObject([{ id: order.orderId, test: true }])
    const token = await addOrderLinkWithToken(s.t.id, s.edition, order.orderId)
    const link = await request(app.getHttpServer())
      .post('/public/order-links/open')
      .send({ token })
      .expect(200)
    expect(link.body).toMatchObject({ order: { number: order.number, test: true } })
  })

  it('is placed only while the shop tests', async () => {
    const s = await testing()
    const reader = await org(s, { tickets: 'read' })
    await endTesting(s.edition)

    const res = await orderAs(s, reader, body(s)).expect(409)

    expect(res.body).toMatchObject({ code: 'shop.closed' })
  })
})
