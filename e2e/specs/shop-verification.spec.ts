import { expect, test } from '../fixtures'
import { SELLER } from '../fixtures/tenants'
import {
  expectAccessible,
  followFolderLink,
  notification,
  panelUrl,
  portalUrl,
  signInToPanel,
} from '../fixtures/ui'

// The verification link of a shop (docs/specs/0030-shop-verification-link.md, e2e): an org issues
// it in the panel for an unpublished edition whose shop is not open, a visitor with no session
// walks the shop under it to the Summary and finds nothing to order, and it stops working once
// the org ends it.

test(
  'an org issues a verification link, its holder walks the shop to the Summary, and an ended link does not work',
  { tag: '@mobile' },
  async ({ page, newContext, accounts, tenants }) => {
    const head = await accounts.create()
    const tenant = await tenants.create({ headEmail: head.email, defaultLocale: 'en' })
    // Not published, and a shop that is not open: nobody without the link sees any of it.
    const edition = await tenants.addEdition(tenant.id, { isActive: true })
    await tenants.sellingShop(tenant.id, edition.id)
    await tenants.closeShop(edition.id, 'We open in spring.')

    await signInToPanel(page, head.email, head.password)
    await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
    const editionMenu = page.getByRole('navigation', { name: edition.name })
    await followFolderLink(editionMenu, 'Shop', 'Settings')
    const section = page.getByRole('region', { name: 'Verification link' })
    await expect(section.getByText('The shop has no verification link.')).toBeVisible()
    await expect(section.getByText('Met')).toHaveCount(3)
    await section.getByRole('button', { name: 'Issue a verification link' }).click()
    await expect(notification(page, 'success', 'The verification link is issued.')).toBeVisible()
    await expect(section.getByText(/will not be shown again/)).toBeVisible()
    const link = await section.getByRole('textbox', { name: 'Verification link' }).inputValue()
    expect(new URL(link).hash).toMatch(/^#.{20,}/)

    // A visitor with no session: the edition's own address is a page not there.
    const visitor = await newContext()
    const guest = await visitor.newPage()
    await guest.goto(portalUrl(`/${tenant.slug}/${edition.slug}`))
    await expect(guest.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await expectAccessible(guest)

    // The link opens the edition's page with its notice.
    await guest.goto(link)
    await expect(guest.getByRole('heading', { name: edition.name, level: 1 })).toBeVisible()
    const notice =
      'This page is shown for verification. The shop does not sell yet, and nothing can be ordered.'
    await expect(guest.getByRole('status')).toHaveText(notice)
    await expectAccessible(guest)

    // Its shop names the seller and its documents, and the way on keeps the link.
    await guest.getByRole('link', { name: 'Choose Standard' }).click()
    await expect(guest.getByRole('status').first()).toHaveText(notice)
    await expect(guest).toHaveURL(/\/verify\/checkout\?.*#.+/)
    await guest.getByRole('link', { name: 'Back to the shop' }).click()
    const band = guest.getByRole('complementary', { name: 'Seller' })
    await expect(band.getByText(SELLER.name)).toBeVisible()
    await expect(band.getByText(SELLER.registrationNumber)).toBeVisible()
    await expect(band.getByRole('link', { name: 'Shop terms' })).toBeVisible()
    await expect(band.getByRole('link', { name: 'Privacy policy' })).toBeVisible()
    await expectAccessible(guest)

    // The checkout walks to the Summary, where there is nothing to order.
    await guest.getByRole('link', { name: 'Choose Standard' }).click()
    await expect(guest.getByRole('button', { name: 'Continue without an account' })).toBeHidden()
    const email = accounts.freshEmail('verifier')
    await guest.getByLabel('Ticket holder’s name or nickname').fill('Ada Lovelace')
    await guest.getByLabel('Email address', { exact: true }).fill(email)
    await guest.getByLabel('Repeat the email address').fill(email)
    await guest.getByLabel('City you travel from').fill('Poznań')
    await expectAccessible(guest)
    for (const step of ['Add-ons', 'Merch', 'Summary']) {
      await guest.getByRole('button', { name: 'Next' }).click()
      await expect(guest.getByRole('heading', { name: step, level: 2 })).toBeVisible()
      await expectAccessible(guest)
    }
    await expect(
      guest.getByText('The shop does not sell yet. Nothing can be ordered.'),
    ).toBeVisible()
    await expect(guest.getByRole('button', { name: /Order/ })).toBeHidden()
    await expect(guest.getByRole('region', { name: 'Seller' }).getByText(SELLER.name)).toBeVisible()
    await expect(guest.getByRole('status').first()).toHaveText(notice)
    expect(await tenants.orders(tenant.id)).toEqual([])

    // The org ends the link: it asks first, and the link says it does not work.
    await expect(section.getByText(/The shop has a verification link/)).toBeVisible()
    await section.getByRole('button', { name: 'End the link' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'End the link' }).click()
    await expect(notification(page, 'success', 'The verification link is ended.')).toBeVisible()
    await expect(section.getByText('The shop has no verification link.')).toBeVisible()

    await guest.goto(link)
    await expect(guest.getByRole('heading', { name: 'This link does not work.' })).toBeVisible()
    await expectAccessible(guest)
    await expect(guest.getByText(edition.name)).toBeHidden()
  },
)
