import { expect, test } from '../fixtures'
import { panelUrl, portalUrl, signInToPanel, signInToPortal } from '../fixtures/ui'

// The orgs of an edition see it before it is published, and walk its shop before it opens
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, e2e): signed in to the portal,
// at the URLs visitors will use, each page saying so. A visitor finds what was there before.

test('an org sees an unpublished edition with its notice, where a visitor finds no page', async ({
  page,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true })
  const org = await accounts.create()
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'read' })
  const url = portalUrl(`/conventions/${tenant.slug}/${edition.slug}`)

  await page.goto(url)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()

  await signInToPortal(page, org.email, org.password)
  await page.goto(url)
  await expect(page.getByRole('heading', { name: edition.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText(
    'This edition is not published. Only its organizers see this page.',
  )

  // The convention's page shows it as the active edition, marked.
  await page.goto(portalUrl(`/conventions/${tenant.slug}`))
  const active = page.getByRole('region', { name: `${edition.name} Not published` })
  await expect(active).toBeVisible()
  await expect(page.getByText('No edition of this convention is active.')).toBeHidden()
})

test('an org with the tickets walks the checkout of a closed shop and orders nothing', async ({
  page,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true, isPublished: true })
  await tenants.sellingShop(tenant.id, edition.id)
  await tenants.closeShop(edition.id, 'We open in spring.')
  const shop = portalUrl(`/conventions/${tenant.slug}/${edition.slug}/shop`)

  // Anyone else reads the organizers' message.
  await page.goto(shop)
  await expect(page.getByText('We open in spring.')).toBeVisible()

  await signInToPortal(page, head.email, head.password)
  await page.goto(shop)
  await expect(page.getByRole('status')).toHaveText(
    'The shop is not open yet. Only the organizers see its offer, and nothing can be ordered.',
  )
  await page.getByRole('link', { name: 'Choose Standard' }).click()

  await page.getByLabel('City you travel from').fill('Poznań')
  for (const step of ['Add-ons', 'Merch', 'Summary']) {
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { name: step, level: 2 })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: /Order/ })).toBeHidden()
  await expect(
    page.getByText(
      'Buyers place their order here once the shop is open to them. Nothing can be ordered now.',
    ),
  ).toBeVisible()
  expect(await tenants.orders(tenant.id)).toEqual([])
})

test('an org without the tickets sees the message of a closed shop', async ({
  page,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true, isPublished: true })
  await tenants.sellingShop(tenant.id, edition.id)
  await tenants.closeShop(edition.id, 'We open in spring.')
  const org = await accounts.create()
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'write' })

  await signInToPortal(page, org.email, org.password)
  await page.goto(portalUrl(`/conventions/${tenant.slug}/${edition.slug}/shop`))
  await expect(page.getByText('We open in spring.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Choose/ })).toBeHidden()
  await expect(page.getByRole('status')).toBeHidden()
})

test("the panel leads to the edition's page and its shop in the portal", async ({
  page,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
  const edition = await tenants.addEdition(tenant.id, { isActive: true })

  await signInToPanel(page, head.email, head.password)
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  await expect(page.getByRole('link', { name: 'View in the portal' })).toHaveAttribute(
    'href',
    portalUrl(`/conventions/${tenant.slug}/${edition.slug}`),
  )

  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}/shop`))
  await expect(page.getByRole('link', { name: 'View the shop in the portal' })).toHaveAttribute(
    'href',
    portalUrl(`/conventions/${tenant.slug}/${edition.slug}/shop`),
  )
})
