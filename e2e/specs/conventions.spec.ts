import { expect, test } from '../fixtures'
import { portalUrl } from '../fixtures/ui'

test('an unpublished edition has no page', async ({ page, accounts, tenants }) => {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email })
  const draft = await tenants.addEdition(tenant.id, { isActive: true })

  await page.goto(portalUrl(`/conventions/${tenant.slug}/${draft.slug}`))
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()

  await page.goto(portalUrl(`/conventions/${tenant.slug}`))
  await expect(page.getByText('No edition of this convention is active.')).toBeVisible()
})
