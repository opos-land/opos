import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { type Selling, selling } from '../fixtures/buying'
import { waitForMail } from '../fixtures/mailpit'
import {
  ageBandChoice,
  expectAccessible,
  followFolderLink,
  notification,
  portalUrl,
  signInThroughLink,
  signInToPanel,
} from '../fixtures/ui'

// Discount codes (docs/specs/0008-discount-codes.md, e2e): an org sets a code in the panel, and a
// buyer enters it at the Summary of the checkout. Each scenario makes its own convention, and the
// Summary with a code meets WCAG 2.1 AA as far as a machine can tell.

const PROVIDER_CONSENT = /terms of the fake payment provider/

const shopOf = (s: Selling) => portalUrl(`/${s.tenant.slug}/${s.edition.slug}/shop`)

/** A visitor's checkout of the ticket type alone, up to the Summary. */
async function toSummary(page: Page, s: Selling, email: string) {
  await page.goto(shopOf(s))
  await page.getByRole('link', { name: 'Choose Standard' }).click()
  await page.getByRole('button', { name: 'Continue without an account' }).click()
  await page.getByLabel('Ticket holder’s name or nickname').fill('Ada Lovelace')
  await ageBandChoice(page, 'adult').check()
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByLabel('Repeat the email address').fill(email)
  await page.getByLabel('City you travel from').fill('Poznań')
  for (const step of ['Add-ons', 'Merch', 'Summary']) {
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { name: step, level: 2 })).toBeVisible()
  }
}

const apply = async (page: Page, code: string) => {
  await page.getByLabel('Discount code').fill(code)
  await page.getByRole('button', { name: 'Apply the code' }).click()
}

const totalDue = (page: Page) =>
  page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Total due' }) })

test('an org makes a code, and a buyer who enters it sees the discount’s line and the new total', async ({
  page,
  newContext,
  accounts,
  tenants,
}) => {
  const s = await selling(tenants, accounts)

  await signInToPanel(page, s.head.email, s.head.password)
  await followFolderLink(
    page.getByRole('navigation', { name: s.edition.name }),
    'Shop',
    'Discount codes',
  )
  await expect(page.getByRole('heading', { name: 'Discount codes', level: 1 })).toBeVisible()
  await expect(page.getByText('The edition has no discount codes yet.')).toBeVisible()
  // A code is added on a page of its own, which leads back to the codes.
  await page.getByRole('link', { name: 'New discount code' }).click()
  await expect(page.getByRole('heading', { name: 'New discount code', level: 1 })).toBeVisible()
  await page.getByLabel('Code', { exact: true }).fill('Early-25')
  await page.getByLabel('Percent off').fill('25')
  await page.getByRole('checkbox', { name: 'Standard' }).click()
  await page.getByLabel('Usage limit').fill('10')
  await page.getByRole('button', { name: 'Add the code' }).click()
  await expect(notification(page, 'success', 'The code is added.')).toBeVisible()
  // The codes are a table: the new one is a row with its uses and what it applies to.
  const row = page.getByRole('row').filter({ hasText: 'EARLY-25' })
  await expect(row.getByRole('cell', { name: '0 of 10' })).toBeVisible()
  await expect(row.getByRole('cell', { name: 'Standard' })).toBeVisible()

  // The org is signed in to the portal too, with the session of the panel: the buyer is a
  // visitor, in a browser of their own.
  const buyer = await (await newContext()).newPage()
  const email = accounts.freshEmail('buyer')
  await toSummary(buyer, s, email)
  await expect(totalDue(buyer)).toContainText('120.00')
  await apply(buyer, 'early-25')

  await expect(buyer.getByRole('rowheader', { name: 'Discount code EARLY-25' })).toBeVisible()
  await expect(totalDue(buyer)).toContainText('90.00')
  await expect(buyer.getByText('Code EARLY-25 is applied.')).toBeVisible()
  await expectAccessible(buyer)
  await buyer.getByRole('button', { name: 'Select all required' }).click()
  await buyer.getByRole('checkbox', { name: PROVIDER_CONSENT }).click()
  await buyer.getByRole('button', { name: 'Order and pay' }).click()
  await expect(buyer.getByRole('heading', { name: 'Fake payment provider' })).toBeVisible()

  // The order holds a use of the code from the moment it is placed.
  expect(await tenants.orders(s.tenant.id)).toMatchObject([
    { status: 'awaiting-payment', email, totalMinor: 9000 },
  ])
})

// The two scenarios of the portal alone also run on a phone.
// An order with nothing to pay is an account's alone (docs/PRODUCT.md, Checkout and orders): the
// guest signs in from the Summary, and the code stays applied.
test(
  'a guest with a 100% code signs in from the Summary and gets a QR code with no payment step',
  { tag: '@mobile' },
  async ({ page, accounts, tenants }) => {
    const s = await selling(tenants, accounts)
    await tenants.addDiscountCode(s.tenant.id, s.edition.id, {
      code: 'guest-100',
      percent: 100,
      ticketTypeIds: [s.catalog.ticketTypeId],
    })
    const guest = await accounts.create()
    const email = guest.email.toLowerCase()

    await toSummary(page, s, accounts.freshEmail('visitor'))
    await apply(page, 'GUEST-100')

    await expect(page.getByRole('rowheader', { name: 'Discount code GUEST-100' })).toBeVisible()
    await expect(totalDue(page)).toContainText('0.00')
    // Nothing is paid, so the provider's own consent is not asked for, and a visitor places none.
    await expect(page.getByRole('checkbox', { name: PROVIDER_CONSENT })).toBeHidden()
    await expect(page.getByRole('button', { name: /^Order/ })).toBeHidden()
    await expectAccessible(page)
    await signInThroughLink(page.getByRole('main').getByRole('link', { name: 'Sign in' }), guest)

    await expect(page.getByRole('heading', { name: 'Summary', level: 2 })).toBeVisible()
    await expect(totalDue(page)).toContainText('0.00')
    await page.getByRole('button', { name: 'Select all required' }).click()
    await page.getByRole('button', { name: 'Order', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Paid', level: 1 })).toBeVisible()
    expect(await tenants.orders(s.tenant.id)).toMatchObject([
      { status: 'paid', email, totalMinor: 0 },
    ])
    const mail = await waitForMail(email, 1, 45_000)
    expect(mail.Subject).toMatch(/^Your order \S+ for .+ is paid$/)
    expect(mail.Text).toMatch(/The QR code of the order \S+: [A-Z2-7]{32}/)
  },
)

test(
  'a code that cannot be used shows one message, whatever is wrong with it',
  { tag: '@mobile' },
  async ({ page, accounts, tenants }) => {
    const s = await selling(tenants, accounts)
    await tenants.addDiscountCode(s.tenant.id, s.edition.id, {
      code: 'ended-50',
      percent: 50,
      ticketTypeIds: [s.catalog.ticketTypeId],
      ended: true,
    })
    // The field stands while some code of the edition could still be used.
    await tenants.addDiscountCode(s.tenant.id, s.edition.id, {
      code: 'spring-10',
      percent: 10,
      ticketTypeIds: [s.catalog.ticketTypeId],
    })

    await toSummary(page, s, accounts.freshEmail('buyer'))
    const refusal = page.getByText('This code cannot be used for this order.')
    await apply(page, 'never-made')
    await expect(refusal).toBeVisible()
    await expectAccessible(page)
    await apply(page, 'ended-50')
    await expect(refusal).toBeVisible()

    await expect(page.getByRole('rowheader', { name: /Discount code/ })).toBeHidden()
    await expect(totalDue(page)).toContainText('120.00')
    await expect(page.getByRole('button', { name: 'Order and pay' })).toBeEnabled()
  },
)
