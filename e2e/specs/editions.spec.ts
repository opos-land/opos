import { expect, test } from '../fixtures'
import { notification, panelUrl, signInToPanel, switchPanelArea, typeDate } from '../fixtures/ui'

// A head enters the convention into its active edition, creates an edition in the convention
// settings, then activates and publishes it in the edition's own settings; the edition active
// before stops being active.

test('a head creates, activates and publishes an edition', async ({ page, accounts, tenants }) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, timezone: 'Europe/Warsaw' })
  await tenants.addEdition(tenant.id, { name: 'This year', slug: 'this-year', isActive: true })

  await signInToPanel(page, head.email, head.password)
  // A single convention opens straight into its active edition.
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/this-year`))

  await switchPanelArea(page, 'Convention settings')
  await page
    .getByRole('navigation', { name: tenant.name })
    .getByRole('link', { name: 'Editions' })
    .click()
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/settings/editions`))
  await expect(page.getByRole('link', { name: 'This year' })).toBeVisible()

  await page.getByRole('link', { name: 'New edition' }).click()
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/settings/editions/new`))
  const create = page.getByRole('region', { name: 'Edition data' })
  await create.getByLabel('Name').fill('Next year')
  await create.getByLabel('Web address', { exact: true }).fill('next-year')
  await typeDate(create, 'Starts', '2027-06-04T10:00')
  await typeDate(create, 'Ends', '2027-06-06T18:00')
  await create.getByRole('button', { name: 'Create the edition' }).click()

  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/next-year`))
  await expect(notification(page, 'success', 'The edition Next year is created.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Next year', level: 1 })).toBeVisible()

  // The edition has a menu of its own, and the convention settings' menu is gone.
  const menu = page.getByRole('navigation', { name: 'Next year' })
  await expect(page.getByRole('navigation', { name: tenant.name })).toHaveCount(0)
  await expect(menu.getByRole('link')).toHaveText(['Dashboard', 'Access', 'Edition settings'])
  // Everything of the shop is folded into one folder, which opens to its sections.
  await expect(menu.getByRole('button')).toHaveText(['Edition page', 'Shop'])
  await menu.getByRole('button', { name: 'Shop' }).click()
  await expect(menu.getByRole('link')).toHaveText([
    'Dashboard',
    'Orders',
    'Emails',
    'Sales',
    'Scanners',
    'Ticket types',
    'Add-ons',
    'Merchandise',
    'Discount codes',
    'Custom fields',
    'Documents and consents',
    'Settings',
    'Access',
    'Edition settings',
  ])

  await menu.getByRole('link', { name: 'Edition settings' }).click()
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/next-year/settings`))
  // The dates are the wall-clock times of the convention's zone.
  await expect(page.getByRole('group', { name: 'Starts', exact: true })).toHaveText(
    /^04\/06\/2027, \u2066?10:00\u2069?$/,
  )

  await page.getByRole('button', { name: 'Activate' }).click()
  await expect(page.getByText("This is the convention's active edition.")).toBeVisible()
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(
    page.getByText('The edition is published: the portal shows it to everyone.'),
  ).toBeVisible()

  expect([...(await tenants.editions(tenant.id))]).toEqual([
    { slug: 'next-year', isActive: true, isPublished: true },
    { slug: 'this-year', isActive: false, isPublished: false },
  ])

  // The area switcher leads to another edition, to the convention settings and back to an edition.
  await switchPanelArea(page, 'This year')
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/this-year`))
  await switchPanelArea(page, 'Convention settings')
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/settings`))
  await switchPanelArea(page, 'Next year')
  await expect(page).toHaveURL(panelUrl(`/${tenant.slug}/editions/next-year`))
})
