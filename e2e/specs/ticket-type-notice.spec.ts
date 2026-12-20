import { selling } from '../fixtures/buying'
import { expect, test } from '../fixtures'
import {
  expectAccessible,
  followFolderLink,
  notification,
  portalUrl,
  signInToPanel,
} from '../fixtures/ui'

// A ticket type's notice (docs/specs/0033-ticket-type-notice.md): an org writes it in the ticket
// type's form and chooses its kind; checkout's first step shows it in a box of that kind above the
// long description, and the shop's lists do not.

const NOTICE = 'If you submitted a programme item, wait with buying it.'
/** A link longer than a phone's screen is wide, which the box wraps rather than scrolls. */
const LINK =
  'https://example.com/programme/submissions/accepted-programme-items-receive-a-discount-code'

test(
  'an org sets a warning on a ticket type, and checkout shows it before the ticket holder',
  { tag: '@mobile' },
  async ({ page, accounts, tenants }) => {
    const { head, tenant, edition } = await selling(tenants, accounts)
    await signInToPanel(page, head.email, head.password)
    await followFolderLink(
      page.getByRole('navigation', { name: edition.name }),
      'Shop',
      'Ticket types',
    )
    await page.getByRole('link', { name: 'Standard', exact: true }).click()

    await page.getByLabel('Notice', { exact: true }).fill(NOTICE)
    await page.getByLabel('Kind of the notice').selectOption('Warning')
    await page.getByRole('button', { name: 'Save the ticket type' }).click()
    await expect(notification(page, 'success', 'The ticket type is saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Notice', { exact: true })).toHaveValue(NOTICE)
    await expect(page.getByLabel('Kind of the notice')).toHaveValue('warning')

    // The shop's list says nothing of it.
    await page.goto(portalUrl(`/${tenant.slug}/${edition.slug}/shop`))
    await expect(page.getByRole('link', { name: 'Choose Standard' })).toBeVisible()
    await expect(page.getByText(NOTICE)).toBeHidden()
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Choose Standard' }).click()

    // Checkout's first step shows it in its box, named for its kind. The org is signed in on the
    // portal too, as the panel and the portal share one session.
    await expect(page.getByRole('heading', { name: 'Ticket holder', level: 2 })).toBeVisible()
    const box = page.getByRole('note', { name: 'Warning' })
    await expect(box).toContainText(NOTICE)
    await expectAccessible(page)
  },
)

// The shop meets WCAG 2.1 AA in both themes (docs/PRODUCT.md, 8): each kind of box, in each.
test(
  'a visitor reads a notice of every kind in checkout, in the light and the dark theme',
  { tag: '@mobile' },
  async ({ page, accounts, tenants }) => {
    const { tenant, edition } = await selling(tenants, accounts)
    const kinds = [
      { name: 'Information', kind: 'info' },
      { name: 'Warning', kind: 'warning' },
      { name: 'Caution', kind: 'caution' },
    ] as const
    for (const [index, { name, kind }] of kinds.entries()) {
      const id = await tenants.addTicketType(tenant.id, edition.id, {
        name,
        priceMinor: 5000,
        bands: ['adult'],
        position: index + 2,
        notice: { text: `${NOTICE} (${kind})\n\nThe code comes from ${LINK}`, kind },
      })
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme })
        await page.goto(portalUrl(`/${tenant.slug}/${edition.slug}/shop/checkout?ticketType=${id}`))
        // The checkout remembers that the visitor goes on without an account.
        if (index === 0 && colorScheme === 'light') {
          const goOn = page.getByRole('button', { name: 'Continue without an account' })
          await expect(goOn).toBeVisible()
          await expectAccessible(page)
          await goOn.click()
        }
        const box = page.getByRole('note', { name })
        await expect(box).toContainText(`${NOTICE} (${kind})`)
        // The long link wraps within the box, and its paragraphs are spaced as any formatted text.
        const [link, edge] = await Promise.all([
          box.getByRole('link').boundingBox(),
          box.boundingBox(),
        ])
        expect(link!.x + link!.width).toBeLessThanOrEqual(edge!.x + edge!.width)
        await expect(box.getByRole('paragraph').first()).toHaveCSS('margin-bottom', '0px')
        await expectAccessible(page)
      }
    }
  },
)
