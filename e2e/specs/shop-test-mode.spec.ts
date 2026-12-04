import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { waitForMail } from '../fixtures/mailpit'
import { notification, panelUrl, portalUrl, signInToPanel, signInToPortal } from '../fixtures/ui'

// A shop tested through a test account (docs/specs/0023-test-a-shop-with-a-test-account.md,
// e2e): an org connects a fake test account and starts a test, orders and pays in the portal as
// a buyer will, sees the order marked as a test order and the scanner refuse it; opening the shop
// asks first, deletes the test order and frees the place it held.

const section = (page: Page, name: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name, level: 2 }) })

test('an org tests a shop through a test account, and opening it deletes the test order', async ({
  page,
  newContext,
  accounts,
  tenants,
}) => {
  test.slow()
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true, isPublished: true })
  const catalog = await tenants.sellingShop(tenant.id, edition.id)
  await tenants.closeShop(edition.id, 'We open in spring.')
  // One place alone: the test order holds it until the test ends.
  await tenants.setCapacity(catalog.ticketTypeId, 1)
  const shop = portalUrl(`/conventions/${tenant.slug}/${edition.slug}/shop`)

  // The org connects the convention's test account, and starts a test of the edition's shop.
  await signInToPanel(page, head.email, head.password)
  await page.goto(panelUrl(`/${tenant.slug}/settings/shop`))
  const account = section(page, 'Test account')
  await expect(account.getByText('No test account is connected.')).toBeVisible()
  await account.getByLabel('Provider').selectOption({ label: 'Fake provider (no real payments)' })
  await account.getByLabel('Account').fill('demo-test')
  await account.getByRole('button', { name: 'Connect the test account' }).click()
  await expect(notification(page, 'success', 'The test account is connected.')).toBeVisible()
  await expect(account.getByText('Ready to sell')).toBeVisible()

  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}/shop`))
  const testMode = section(page, 'Test mode')
  await testMode.getByRole('button', { name: 'Start a test' }).click()
  await expect(notification(page, 'success', 'The test has started.')).toBeVisible()
  await expect(testMode.getByText(/The shop has been in test mode since/)).toBeVisible()

  // A visitor still reads the organizers' message.
  const visitor = await (await newContext()).newPage()
  await visitor.goto(shop)
  await expect(visitor.getByText('We open in spring.')).toBeVisible()

  // The org orders in the portal as a buyer will, and pays at the fake provider.
  await signInToPortal(page, head.email, head.password)
  await page.goto(shop)
  await expect(page.getByRole('status')).toContainText('The shop is in test mode.')
  await page.getByRole('link', { name: 'Choose Standard' }).click()
  await page.getByLabel('City you travel from').fill('Poznań')
  for (const step of ['Add-ons', 'Merch', 'Summary']) {
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { name: step, level: 2 })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Select all required' }).click()
  await page.getByRole('checkbox', { name: /terms of the fake payment provider/ }).click()
  await page.getByRole('button', { name: 'Order and pay' }).click()
  await expect(page.getByRole('heading', { name: 'Fake payment provider' })).toBeVisible()
  await page.getByRole('link', { name: 'Pay', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Paid', level: 1 })).toBeVisible()
  await expect(page.getByText(/This is a test order/)).toBeVisible()
  expect(await tenants.orders(tenant.id)).toMatchObject([{ status: 'paid' }])

  // Its email says it is a test order, and its QR code admits nobody.
  const mail = await waitForMail(head.email, 1, 60_000)
  expect(mail.Subject).toMatch(/^\[Test order\] Your order \S+ for .+ is paid$/)
  const code = /The QR code of the order \S+: ([A-Z2-7]{32})/.exec(mail.Text)?.[1]
  expect(code).toBeDefined()

  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}/scanners`))
  await page.getByRole('link', { name: 'Enable a scanner' }).click()
  await page.getByLabel('Name of the scanner').fill('Main gate')
  await page.getByRole('button', { name: 'Enable the scanner' }).click()
  const link = await page.getByText(/\/scanner#[A-Za-z0-9_-]{43}$/).textContent()
  const phone = await (await newContext({ viewport: { width: 360, height: 800 } })).newPage()
  await phone.goto(link!)
  await phone.getByLabel('QR code').fill(code!)
  await phone.getByRole('button', { name: 'Read the code' }).click()
  await expect(phone.getByRole('alert')).toContainText('Not valid')
  await expect(phone.getByRole('alert')).toContainText(
    'This code is of a test order: it admits nobody.',
  )

  // The panel marks it among the edition's orders.
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}/orders`))
  await expect(page.getByRole('row').nth(1).getByText('Test order')).toBeVisible()

  // Opening the shop asks first, naming the test order that goes, and frees its place.
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}/shop`))
  await page.getByRole('button', { name: 'Open the shop' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('Open the shop and delete 1 test order?')
  await dialog.getByRole('button', { name: 'Open the shop' }).click()
  await expect(notification(page, 'success', 'The shop is open.')).toBeVisible()
  expect(await tenants.orders(tenant.id)).toEqual([])

  await visitor.goto(shop)
  await expect(visitor.getByRole('link', { name: 'Choose Standard' })).toBeVisible()
})
