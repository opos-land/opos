import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { type TenantFactory } from '../fixtures/tenants'
import {
  ageBandChoice,
  expectAccessible,
  followFolderLink,
  notification,
  panelUrl,
  portalUrl,
  signInToPanel,
  signInToPortal,
} from '../fixtures/ui'

// Age band messages and blocks (docs/specs/0026-age-band-messages-and-blocks.md): an org sets the
// senior age and says what each band gets, blocking the child one; the shop shows the notice and
// stops a buyer who chooses the band; a senior buying a paid ticket type is offered the free one.

const CHILD_MESSAGE = 'Children under 13 enter free with a guardian, with no ticket.'
const SENIOR_MESSAGE = 'Seniors may take the free ticket type, and pay for merchandise only.'
const PROVIDER_CONSENT = /terms of the fake payment provider/

type Accounts = Parameters<Parameters<typeof test>[2]>[0]['accounts']

/**
 * A convention whose edition sells a paid "Weekend" ticket type and a free "Senior" one, both
 * allowing seniors and offering the T-shirt, with the ages at 13, 18 and 65, the child band
 * blocked and a message for the senior one.
 */
async function selling(tenants: TenantFactory, accounts: Accounts) {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true, isPublished: true })
  const catalog = await tenants.sellingShop(tenant.id, edition.id, { ticketName: 'Weekend' })
  await tenants.addTicketType(tenant.id, edition.id, {
    name: 'Senior',
    priceMinor: 0,
    bands: ['senior'],
    merchandiseItemIds: [catalog.shirtId],
  })
  return { head, tenant, edition, catalog }
}

const step = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name, level: 2 })).toBeVisible()
const next = (page: Page) => page.getByRole('button', { name: 'Next' }).click()

/** The first step as a visitor fills it, the age band left for the scenario to choose. */
async function fillHolder(page: Page, email: string) {
  await page.getByRole('button', { name: 'Continue without an account' }).click()
  await page.getByLabel('Ticket holder’s name or nickname').fill('Ada Lovelace')
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByLabel('Repeat the email address').fill(email)
  await page.getByLabel('City you travel from').fill('Poznań')
}

async function payAtProvider(page: Page) {
  await page.getByRole('button', { name: 'Select all required' }).click()
  await page.getByRole('checkbox', { name: PROVIDER_CONSENT }).click()
  await page.getByRole('button', { name: 'Order and pay' }).click()
  await expect(page.getByRole('heading', { name: 'Fake payment provider' })).toBeVisible()
  await page.getByRole('link', { name: 'Pay', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Paid', level: 1 })).toBeVisible()
}

test('an org sets the senior age, a message for each band and blocks the child band', async ({
  page,
  accounts,
  tenants,
}) => {
  const { head, tenant, edition } = await selling(tenants, accounts)
  await signInToPanel(page, head.email, head.password)
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  await followFolderLink(
    page.getByRole('navigation', { name: edition.name }),
    'Shop',
    'Custom fields',
  )

  await page.getByLabel('A teen from the age of').fill('13')
  await page.getByLabel('An adult from the age of').fill('18')
  // The senior band, with its message, is there only once its age is.
  await expect(page.getByRole('group', { name: 'Senior' })).toBeHidden()
  await page.getByLabel('A senior from the age of').fill('65')
  await page.getByLabel('Message for a senior').fill(SENIOR_MESSAGE)

  // A blocked band needs a message, said beside its field, and nothing is saved.
  const child = page.getByRole('group', { name: 'Child' })
  await child.getByRole('checkbox', { name: 'Sell no ticket to this band' }).click()
  await page.getByRole('button', { name: 'Save the age bands' }).click()
  await expect(page.getByText('A blocked band needs a message.')).toBeVisible()
  await child.getByLabel('Message for a child').fill(CHILD_MESSAGE)
  await page.getByRole('button', { name: 'Save the age bands' }).click()
  await expect(notification(page, 'success', 'The age bands are saved.')).toBeVisible()

  // What was saved comes back, and the shop tells the blocked band before its ticket types.
  await page.reload()
  await expect(page.getByLabel('A senior from the age of')).toHaveValue('65')
  await expect(page.getByLabel('Message for a child')).toHaveValue(CHILD_MESSAGE)
  await expect(
    page
      .getByRole('group', { name: 'Child' })
      .getByRole('checkbox', { name: 'Sell no ticket to this band' }),
  ).toBeChecked()
  await page.goto(portalUrl(`/${tenant.slug}/${edition.slug}`))
  await expect(page.getByText(CHILD_MESSAGE)).toBeVisible()
})

test.describe('buyers', () => {
  test.use({ viewport: { width: 360, height: 800 } })

  async function setUp(tenants: TenantFactory, accounts: Accounts) {
    const convention = await selling(tenants, accounts)
    await tenants.setAgeBands(convention.edition.id, {
      ages: { teen: 13, adult: 18, senior: 65 },
      bands: {
        child: { message: CHILD_MESSAGE, blocked: true },
        senior: { message: SENIOR_MESSAGE },
      },
    })
    return {
      ...convention,
      shop: portalUrl(`/${convention.tenant.slug}/${convention.edition.slug}/shop`),
    }
  }

  test(
    'a buyer is told of the blocked band, stopped on it, and a senior takes the free ticket type',
    { tag: '@mobile' },
    async ({ page, accounts, tenants }) => {
      const { tenant, shop } = await setUp(tenants, accounts)
      // A free ticket is ordered only from an account, so the buyer is signed in.
      const buyer = await accounts.create()
      await signInToPortal(page, buyer.email, buyer.password)

      // The edition's page tells the blocked band above its ticket types.
      await page.goto(shop.replace(/\/shop$/, ''))
      await expect(page.getByText(CHILD_MESSAGE)).toBeVisible()
      await expectAccessible(page)
      // So does the shop page.
      await page.goto(shop)
      await expect(page.getByText(CHILD_MESSAGE)).toBeVisible()
      await expectAccessible(page)
      await page.getByRole('link', { name: 'Choose Weekend' }).click()

      await step(page, 'Ticket holder')
      await page.getByLabel('Ticket holder’s name or nickname').fill('Ada Lovelace')
      await page.getByLabel('City you travel from').fill('Poznań')
      // The child band: its message stands in the step, and the buyer goes no further.
      await ageBandChoice(page, 'child').check()
      await expect(page.getByText(CHILD_MESSAGE)).toBeVisible()
      await expect(page.getByLabel('City you travel from')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
      await expectAccessible(page)

      // A senior has a message of its own, and is offered the free ticket type.
      await ageBandChoice(page, 'senior').check()
      await expect(page.getByText(SENIOR_MESSAGE)).toBeVisible()
      await expect(
        page.getByText('A free ticket type is sold for this age band: Senior.'),
      ).toBeVisible()
      await expectAccessible(page)
      await page.getByRole('button', { name: 'Switch to Senior' }).click()
      // What was entered stays.
      await expect(page.getByLabel('Ticket holder’s name or nickname')).toHaveValue('Ada Lovelace')
      await expect(page.getByLabel('City you travel from')).toHaveValue('Poznań')
      await expect(page.getByText('A free ticket type is sold')).toBeHidden()
      await next(page)

      // The ticket is free, and the T-shirt alone is paid for.
      await step(page, 'Merch')
      const shirt = page
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading', { name: 'T-shirt' }) })
      await shirt
        .getByRole('radiogroup', { name: 'Size' })
        .getByRole('radio', { name: 'M' })
        .click()
      await shirt.getByRole('button', { name: 'Add to the order' }).click()
      await expect(page.getByText(/Total: .*80\.00/)).toBeVisible()
      await next(page)
      await step(page, 'Summary')
      await expectAccessible(page)
      await payAtProvider(page)

      expect(await tenants.orders(tenant.id)).toMatchObject([
        { status: 'paid', email: buyer.email.toLowerCase(), accountId: buyer.id, totalMinor: 8000 },
      ])
    },
  )

  test(
    'a senior who keeps the paid ticket type pays for it',
    { tag: '@mobile' },
    async ({ page, accounts, tenants }) => {
      const { tenant, shop } = await setUp(tenants, accounts)

      await page.goto(shop)
      await page.getByRole('link', { name: 'Choose Weekend' }).click()
      await step(page, 'Ticket holder')
      await fillHolder(page, accounts.freshEmail('buyer'))
      await ageBandChoice(page, 'senior').check()
      await page.getByRole('button', { name: 'Keep Weekend' }).click()
      await expect(page.getByText('A free ticket type is sold')).toBeHidden()
      await next(page)
      await next(page)
      await next(page)
      await step(page, 'Summary')
      await payAtProvider(page)

      expect(await tenants.orders(tenant.id)).toMatchObject([{ status: 'paid', totalMinor: 12000 }])
    },
  )
})
