import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { picture } from '../fixtures/documents'
import { notification, panelUrl, portalUrl, signInToPanel } from '../fixtures/ui'

// An edition's partners (docs/specs/0018-edition-partners.md): an org who holds the edition's page
// of an edition alone names their sections and adds the partners in the panel, and a visitor sees
// them on the edition's page, the large ones first.

const menu = (page: Page, edition: string) => page.getByRole('navigation', { name: edition })

test('an org adds the partners of an edition, and a visitor sees them on its page', async ({
  page,
  newContext,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const org = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email })
  const edition = await tenants.addEdition(tenant.id, {
    name: `Thanks ${tenant.slug}`,
    isActive: true,
    isPublished: true,
  })
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'write' })

  // The partners stand in the folder of the edition's page: the org opens nothing else of it.
  await signInToPanel(page, org.email, org.password)
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  const editionMenu = menu(page, edition.name)
  await expect(editionMenu.getByRole('link')).toHaveText(['Dashboard'])
  await editionMenu.getByRole('button', { name: 'Edition page' }).click()
  await editionMenu.getByRole('link', { name: 'Partners' }).click()
  await expect(page.getByText(/has no partner sections yet/)).toBeVisible()

  // A section first, on a page of its own, which leads back to the list.
  await page.getByRole('link', { name: 'New section' }).click()
  await page.getByLabel('Name').fill('Sponsors')
  await page.getByRole('button', { name: 'Add the section' }).click()
  await expect(notification(page, 'success', 'The section is added.')).toBeVisible()
  const sponsors = page.getByRole('region', { name: 'Sponsors' })
  await expect(sponsors.getByText('No partner stands in this section yet.')).toBeVisible()

  // A small partner with no logo, then a large one with its link, its description and its logo.
  await sponsors.getByRole('link', { name: 'Add a partner' }).click()
  await page.getByLabel('Name').fill('Tavern Under the Dice')
  await page.getByLabel('Size').selectOption('small')
  await page.getByRole('button', { name: 'Add the partner' }).click()
  await expect(notification(page, 'success', 'The partner is added.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tavern Under the Dice', level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'All partners' }).click()
  await page.getByRole('link', { name: 'New partner' }).click()
  await page.getByLabel('Name').fill('Dragon Press')
  await page.getByLabel('Size').selectOption('large')
  await page.getByLabel('Link to its site').fill('https://dragon-press.example')
  await page.getByLabel('Description').fill('Board games since 1999.')
  await page.getByRole('button', { name: 'Add the partner' }).click()
  await expect(page.getByRole('heading', { name: 'Dragon Press', level: 1 })).toBeVisible()
  const logo = page.getByRole('region', { name: 'Logo' })
  await expect(logo.getByText('The partner has no logo.')).toBeVisible()
  await logo.getByLabel('New logo').setInputFiles({
    name: 'dragon-press.png',
    mimeType: 'image/png',
    buffer: picture(400, 200),
  })
  await logo.getByRole('button', { name: 'Set the logo' }).click()
  await expect(notification(page, 'success', 'The logo is saved.')).toBeVisible()
  await expect(logo.getByRole('img', { name: 'Logo of Dragon Press' })).toBeVisible()

  // The list shows them as the edition's page will: the large one first.
  await page.getByRole('link', { name: 'All partners' }).click()
  await expect(
    page.getByRole('table', { name: 'Partners of Sponsors' }).getByRole('row').nth(1),
  ).toContainText('Dragon Press')

  // A visitor sees them at the end of the edition's page, the logo leading to the partner's site.
  const visitor = await (await newContext()).newPage()
  await visitor.goto(portalUrl(`/${tenant.slug}/${edition.slug}`))
  const partners = visitor.getByRole('region', { name: 'Partners of the edition' })
  await expect(partners.getByRole('heading', { name: 'Sponsors', level: 3 })).toBeVisible()
  const press = partners.getByRole('link', { name: 'Dragon Press' })
  await expect(press).toHaveAttribute('href', 'https://dragon-press.example')
  await expect(press.getByRole('img', { name: 'Dragon Press' })).toBeVisible()
  await expect(partners.getByText('Board games since 1999.')).toBeVisible()
  await expect(partners.getByText('Tavern Under the Dice')).toBeVisible()
})
