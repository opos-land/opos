import { type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { buy, pay, type Selling, selling, sellingAnother } from '../fixtures/buying'
import { type Mail, waitForMail } from '../fixtures/mailpit'
import {
  expectAccessible,
  panelUrl,
  portalUrl,
  signInToPanel,
  signInToPortal,
} from '../fixtures/ui'

// An account's orders across conventions (docs/specs/0025-account-orders-across-conventions.md,
// e2e), on a phone 360 px wide: a short row of each, grouped by edition on a page of the account,
// which opens the order's own page with its QR code and what was handed out of it. Every page of
// the portal a scenario stops at meets WCAG 2.1 AA as far as a machine can tell.

test.use({ viewport: { width: 360, height: 800 } })

const PICKUP = 'At the merchandise desk in hall A.'

/** The group of an edition on the account's page of its orders, by the heading naming it. */
const group = (page: Page, s: Selling) =>
  page.getByRole('region', { name: s.edition.name, exact: true })

/** A line of an order, by the start of what it holds. */
const line = (scope: Page | Locator, name: string) =>
  scope.getByRole('rowheader', { name: new RegExp(`^${name}`) })

/** The order link an email carries: the portal's address with the token after the `#`. */
function orderLinkIn(mail: Mail) {
  const link = /https?:\/\/[^\s<>]+\/order#[A-Za-z0-9_-]{43}/.exec(mail.Text)?.[0]
  if (!link) throw new Error(`no order link in "${mail.Subject}"`)
  return link
}

/** A paid order placed under the account's email, to which paying it attaches it. */
async function paidOrder(
  request: APIRequestContext,
  s: Selling,
  email: string,
  extras: { shirt?: boolean; pin?: boolean } = {},
) {
  const order = await buy(request, s, { email, ...extras })
  await pay(request, order)
  return order
}

test(
  'an account finds its orders of every convention from the header, by edition, the latest first',
  { tag: '@mobile' },
  async ({ page, request, accounts, tenants }) => {
    test.slow()
    const first = await selling(tenants, accounts)
    const second = await sellingAnother(tenants, first)
    const other = await selling(tenants, accounts)
    const buyer = await accounts.create()
    const older = await paidOrder(request, first, buyer.email)
    const middle = await paidOrder(request, other, buyer.email)
    const latest = await paidOrder(request, second, buyer.email)

    await signInToPortal(page, buyer.email, buyer.password)
    // From the portal's header, on any page.
    await page.goto(portalUrl('/'))
    await page.getByRole('banner').getByRole('link', { name: 'My orders' }).click()
    await expect(page.getByRole('heading', { name: 'My orders', level: 1 })).toBeVisible()
    await expect(
      group(page, first).getByRole('heading', { name: `Order ${older.number}` }),
    ).toBeVisible()

    // A group for each edition, the edition of the latest order first, each with its own orders.
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      second.edition.name,
      other.edition.name,
      first.edition.name,
    ])
    await expect(
      group(page, second).getByRole('heading', { name: `Order ${latest.number}` }),
    ).toBeVisible()
    await expect(
      group(page, other).getByRole('heading', { name: `Order ${middle.number}` }),
    ).toBeVisible()
    await expect(group(page, other).getByText(other.tenant.name)).toBeVisible()
    await expect(
      group(page, first).getByRole('heading', { name: `Order ${latest.number}` }),
    ).toBeHidden()
    await expectAccessible(page)

    // An order opens on a page of its own, which leads back to the orders.
    await group(page, other)
      .getByRole('link', { name: `Order ${middle.number}` })
      .click()
    await expect(page).toHaveURL(
      portalUrl(`/account/orders/${other.tenant.slug}/${middle.orderId}`),
    )
    await expect(
      page.getByRole('heading', { name: `Order ${middle.number}`, level: 1 }),
    ).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('main').getByRole('link', { name: 'My orders' }).click()
    await expect(page.getByRole('heading', { name: 'My orders', level: 1 })).toBeVisible()

    // An edition's page opens from its group.
    await group(page, other).getByRole('link', { name: other.edition.name }).click()
    await expect(page).toHaveURL(portalUrl(`/${other.tenant.slug}/${other.edition.slug}`))
    await expect(page.getByRole('heading', { name: other.edition.name, level: 1 })).toBeVisible()

    // The edition's page leads, beside its shop, straight to the order that holds the ticket.
    await expect(page.getByRole('link', { name: 'Buy a ticket' })).toBeVisible()
    await page.getByRole('link', { name: 'My ticket' }).click()
    await expect(page).toHaveURL(
      portalUrl(`/account/orders/${other.tenant.slug}/${middle.orderId}`),
    )
    await expect(
      page.getByRole('img', { name: `QR code of the order ${middle.number}` }),
    ).toBeVisible()
  },
)

test(
  'an account sees the QR code of its order, and what an org handed out of it',
  { tag: '@mobile' },
  async ({ page, newContext, request, accounts, tenants }) => {
    test.slow()
    const s = await selling(tenants, accounts)
    await tenants.setPickupInformation(s.edition.id, PICKUP)
    const buyer = await accounts.create()
    const order = await paidOrder(request, s, buyer.email, { shirt: true, pin: true })

    await signInToPortal(page, buyer.email, buyer.password)
    await page.goto(portalUrl('/account/orders'))
    // The list holds a short row of the order; its page holds the code and what it holds.
    const ours = group(page, s)
    const row = ours.getByRole('link', { name: `Order ${order.number}` })
    await expect(row).toBeVisible()
    await expect(ours.getByRole('img')).toHaveCount(0)
    await row.click()
    await expect(
      page.getByRole('heading', { name: `Order ${order.number}`, level: 1 }),
    ).toBeVisible()
    await expect(
      page.getByRole('img', { name: `QR code of the order ${order.number}` }),
    ).toBeVisible()
    await expect(line(page, 'T-shirt')).toContainText('To pick up')
    await expect(line(page, 'Enamel pin')).toContainText('To pick up')
    await expect(page.getByText(PICKUP)).toBeVisible()
    await expectAccessible(page)

    // The head marks the entry and the pin handed out in the panel, in a browser of their own.
    const org = await (await newContext()).newPage()
    await signInToPanel(org, s.head.email, s.head.password)
    await org.goto(panelUrl(`/${s.tenant.slug}/editions/${s.edition.slug}/orders/${order.orderId}`))
    await expect(
      org.getByRole('heading', { name: `Order ${order.number}`, level: 1 }),
    ).toBeVisible()
    for (const name of ['Standard', 'Enamel pin']) {
      await org.getByRole('button', { name: `Mark ${name} as handed out` }).click()
      await expect(
        org.getByRole('button', { name: `Take back the hand-out of ${name}` }),
      ).toBeVisible()
    }

    await page.reload()
    // Each with when, to the minute.
    await expect(line(page, 'Standard')).toContainText(/Entered .*\d{1,2}:\d{2}/)
    await expect(line(page, 'Enamel pin')).toContainText(/Picked up .*\d{1,2}:\d{2}/)
    await expect(line(page, 'T-shirt')).toContainText('To pick up')
    await expect(page.getByText(PICKUP)).toBeVisible()
    await expect(page.getByText('Everything picked up')).toBeHidden()
    await expectAccessible(page)

    // The order's link tells the same.
    await page.goto(orderLinkIn(await waitForMail(buyer.email, 1, 60_000)))
    await expect(
      page.getByRole('heading', { name: `Order ${order.number}`, level: 1 }),
    ).toBeVisible()
    await expect(line(page, 'Standard')).toContainText(/Entered .*\d{1,2}:\d{2}/)
    await expect(line(page, 'Enamel pin')).toContainText(/Picked up .*\d{1,2}:\d{2}/)
    await expect(line(page, 'T-shirt')).toContainText('To pick up')
    await expectAccessible(page)
  },
)

test(
  'an account pays an unpaid order from its orders, and comes back to the convention’s page',
  { tag: '@mobile' },
  async ({ page, request, accounts, tenants }) => {
    const s = await selling(tenants, accounts)
    const buyer = await accounts.create()
    // Placed, and left at the provider unpaid.
    const order = await buy(request, s, { email: buyer.email })
    await tenants.attachOrder(order.orderId, buyer.id)

    await signInToPortal(page, buyer.email, buyer.password)
    await page.goto(portalUrl('/account/orders'))
    const ours = group(page, s)
    await expect(ours.getByText('Awaiting payment')).toBeVisible()
    await expectAccessible(page)
    await ours.getByRole('link', { name: `Order ${order.number}` }).click()
    await expect(
      page.getByRole('heading', { name: `Order ${order.number}`, level: 1 }),
    ).toBeVisible()
    await expect(page.getByRole('img')).toHaveCount(0)
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Pay now' }).click()
    await expect(page.getByRole('heading', { name: 'Fake payment provider' })).toBeVisible()
    await page.getByRole('link', { name: 'Pay', exact: true }).click()

    await expect(page).toHaveURL(portalUrl(`/${s.tenant.slug}`))
    const there = page.getByRole('region', { name: 'My orders' })
    await expect(there.getByText('Paid', { exact: true })).toBeVisible({ timeout: 20_000 })
  },
)
