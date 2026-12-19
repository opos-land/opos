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

test.use({ viewport: { width: 360, height: 800 } })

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
    await page.getByRole('link', { name: 'Choose Standard' }).click()

    // Checkout's first step shows it in its box, named for its kind. The org is signed in on the
    // portal too, as the panel and the portal share one session.
    await expect(page.getByRole('heading', { name: 'Ticket holder', level: 2 })).toBeVisible()
    const box = page.getByRole('note', { name: 'Warning' })
    await expect(box).toContainText(NOTICE)
    await expectAccessible(page)
  },
)
