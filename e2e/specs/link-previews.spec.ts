import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { picture } from '../fixtures/documents'
import { notification, panelUrl, portalUrl, signInToPanel } from '../fixtures/ui'

// The previews of shared links (docs/specs/0024-link-previews.md): an org who holds the edition's
// page sets what a link to it shows, sees it in the panel as a link shows it, and the head of the
// edition's page and of its shop then carries it.

const menu = (page: Page, edition: string) => page.getByRole('navigation', { name: edition })

const choose = (page: Page, width: number, height: number) =>
  page.getByLabel('Preview picture').setInputFiles({
    name: 'card.png',
    mimeType: 'image/png',
    buffer: picture(width, height),
  })

test("an org sets what a link to the edition's page shows, and its shop's link shows it too", async ({
  page,
  request,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const org = await accounts.create()
  const tenant = await tenants.create({
    headEmail: head.email,
    timezone: 'Europe/Warsaw',
    defaultLocale: 'en',
  })
  const edition = await tenants.addEdition(tenant.id, {
    name: `Shared ${tenant.slug}`,
    startsInDays: 10,
    isPublished: true,
    venue: { name: 'Congress Hall', address: '1 Main St', city: 'Poznań' },
  })
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'write' })

  await signInToPanel(page, org.email, org.password)
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  const editionMenu = menu(page, edition.name)
  await editionMenu.getByRole('button', { name: 'Edition page' }).click()
  await editionMenu.getByRole('link', { name: 'Link preview' }).click()
  await expect(page.getByRole('heading', { name: 'Link preview', level: 1 })).toBeVisible()

  // With nothing of its own, the link says when and where the edition takes place.
  const card = page.getByRole('figure', { name: 'How the link looks when shared' })
  await expect(card.getByText(edition.name, { exact: true })).toBeVisible()
  await expect(card.getByText(/Congress Hall, 1 Main St, Poznań/)).toBeVisible()

  // The description shows as it is typed, and is saved trimmed.
  await page.getByLabel('Description').fill('  Three days of games in Poznań ')
  await expect(card.getByText('Three days of games in Poznań')).toBeVisible()
  await page.getByRole('button', { name: 'Save the description' }).click()
  await expect(notification(page, 'success', 'The description is saved.')).toBeVisible()
  // The form fills anew from the page once it is read back, after the notification: a picture
  // chosen before then would be emptied with it.
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveValue(
    'Three days of games in Poznań',
  )

  // A picture below 1200 × 630 is refused, saying the size it needs; one of that size is taken.
  await choose(page, 1000, 600)
  await page.getByRole('button', { name: 'Set the picture' }).click()
  await expect(
    notification(
      page,
      'warning',
      'This image is too small: it must be at least 1200 × 630 px. Choose a larger one.',
    ),
  ).toBeVisible()
  await choose(page, 1200, 630)
  await page.getByRole('button', { name: 'Set the picture' }).click()
  await expect(notification(page, 'success', 'The picture is saved.')).toBeVisible()
  await expect(card.getByRole('img', { name: 'Picture of the link preview' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove the picture' })).toBeVisible()

  // The head of the edition's page, and of its shop, which has nothing of its own.
  for (const [path, title] of [
    [`/${tenant.slug}/${edition.slug}`, edition.name],
    [`/${tenant.slug}/${edition.slug}/shop`, `Shop · ${edition.name}`],
  ]) {
    const html = await (await request.get(portalUrl(path))).text()
    expect(html).toContain(`<meta property="og:title" content="${title}" data-server-head>`)
    expect(html).toContain(
      '<meta property="og:description" content="Three days of games in Poznań" data-server-head>',
    )
    expect(html).toContain(
      '<meta name="twitter:card" content="summary_large_image" data-server-head>',
    )
    expect(html).toContain('<meta property="og:image:width" content="1200" data-server-head>')
    const image = /<meta property="og:image" content="([^"]+)" data-server-head>/.exec(html)?.[1]
    expect(image).toContain('/link-preview-files/')
    const served = await request.get(image!)
    expect(served.status()).toBe(200)
    expect(served.headers()['content-type']).toBe('image/jpeg')
  }
})
