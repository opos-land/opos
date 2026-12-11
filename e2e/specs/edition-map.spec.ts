import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { notification, panelUrl, portalUrl, signInToPanel } from '../fixtures/ui'

// An edition's map (docs/specs/0021-edition-map.md): an org who holds the edition's page of an
// edition alone sets its venue's point by pressing the map and adds a tram stop, and a visitor
// sees both on the edition's page, chooses the stop and is led to the venue.

const menu = (page: Page, edition: string) => page.getByRole('navigation', { name: edition })

/** Presses the map in its middle, once MapLibre has drawn it. */
async function pressMap(page: Page) {
  const canvas = page.locator('.opos-map canvas')
  await expect(canvas).toBeVisible()
  await canvas.click()
}

/** Asks the map to set a point with its button, then presses it in its middle. */
async function setPoint(page: Page, button: string) {
  await page.getByRole('button', { name: button }).click()
  await pressMap(page)
}

test("an org sets an edition's venue and a tram stop on its map, and a visitor finds them", async ({
  page,
  newContext,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const org = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email })
  const edition = await tenants.addEdition(tenant.id, {
    name: `Mapped ${tenant.slug}`,
    isActive: true,
    isPublished: true,
  })
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'write' })
  const editionPage = portalUrl(`/${tenant.slug}/${edition.slug}`)

  // With no venue and nothing on the way to it, the edition's page has no part Map.
  await page.goto(editionPage)
  await expect(page.getByRole('heading', { name: edition.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Map', exact: true })).toHaveCount(0)

  // The map stands in the folder of the edition's page, after the FAQ.
  await signInToPanel(page, org.email, org.password)
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  const editionMenu = menu(page, edition.name)
  await editionMenu.getByRole('button', { name: 'Edition page' }).click()
  await editionMenu.getByRole('link', { name: 'Map' }).click()

  // The venue's point is where the map was pressed once its button asked for it; nobody types it,
  // and a press on the map alone changes nothing.
  const venue = page.getByRole('region', { name: 'Venue' })
  await venue.getByLabel('Name of the place').fill('Hala Zabłocie')
  await venue.getByLabel('City').fill('Kraków')
  await expect(venue.getByText('No point yet')).toBeVisible()
  await pressMap(page)
  await expect(venue.getByText('No point yet')).toBeVisible()
  await setPoint(page, 'Set the venue’s point')
  await expect(venue.getByText(/^-?\d+(\.\d+)?, -?\d+(\.\d+)?$/)).toBeVisible()
  await expect(venue.getByRole('button', { name: 'Change the venue’s point' })).toBeVisible()
  await venue.getByRole('button', { name: 'Save the venue' }).click()
  await expect(notification(page, 'success', 'The venue is saved.')).toBeVisible()

  // A tram stop on a page of its own, with its lines and its point.
  await page.getByRole('link', { name: 'New travel option' }).click()
  await expect(page.getByRole('radio', { name: 'Tram' })).toBeChecked()
  await page.getByLabel('Name', { exact: true }).fill('Zabłocie')
  await page.getByLabel('Lines').fill('3, 9, 24')
  await page.getByLabel('Walk to the venue').fill('4')
  await setPoint(page, 'Set the point')
  await page.getByRole('button', { name: 'Add the travel option' }).click()
  await expect(notification(page, 'success', 'The travel option is added.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Zabłocie', level: 1 })).toBeVisible()

  // A visitor finds both on the edition's page, chooses the stop and is led to the venue.
  const visitor = await (await newContext()).newPage()
  await visitor.goto(editionPage)
  const part = visitor.getByRole('region', { name: 'Map', exact: true })
  await expect(part.getByText('Hala Zabłocie')).toBeVisible()
  const stop = part.getByRole('button', { name: /^Zabłocie Tram/ })
  await expect(stop).toContainText('4 min walk')
  await stop.click()
  await expect(stop).toHaveAttribute('aria-pressed', 'true')
  await expect(part.getByRole('button', { name: 'Tram: Zabłocie' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(part.getByRole('link', { name: 'Take me there' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-?\d/,
  )
  await expect(
    visitor.getByRole('navigation', { name: 'On this page' }).getByRole('link', {
      name: 'Map',
    }),
  ).toHaveAttribute('href', '#getting-there')
})
