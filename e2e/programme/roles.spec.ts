import { test, expect } from '@playwright/test'
import { conventions, Pilot } from './pilot'

// These four contexts have no assigned step in the 28 guided journeys.
for (const convention of conventions) {
  test.describe(convention.name, { tag: ['@roles', '@' + convention.id] }, () => {
    test('TP-12 a user from another edition reports without attaching local account details', async ({
      page,
      isMobile,
    }) => {
      const ui = new Pilot(page, isMobile, convention)
      await ui.load()
      await ui.as('other')
      await ui.open('issues')
      await ui.absent('issue-history')
      await ui.absent('issue-inbox')
      await expect(
        ui.field('issue-mode').locator('option[value="account"], option[value="personal"]'),
      ).toHaveCount(0)
      await ui.select('issue-mode', 'email')
      await ui.fill('issue-email', 'bad')
      await ui.click('issue-send')
      await ui.onScreen('issue-email-error')
      await ui.absent('issue-receipt')
      await ui.fill('issue-email', 'contact@example.invalid')
      await ui.click('issue-send')
      await ui.onScreen('issue-receipt')
      await ui.absent('issue-history')
      await ui.absent('issue-body')
    })

    test('TP-12 a user from another convention returns from directions to the public result', async ({
      page,
      isMobile,
    }) => {
      const ui = new Pilot(page, isMobile, convention)
      await ui.load()
      await ui.as('tenant')
      await ui.open('explore')
      await ui.fill('find-item', 'R-12')
      await ui.click('find-go')
      await ui.click('result-R-12')
      await ui.contains('R-12', 'item-detail')
      await ui.absent('withdraw')
      await ui.click('detail-room')
      await ui.visible('to-node')
      await expect(page).toHaveURL(/#\/pilot\/venue\//)
      await page.goBack()
      await ui.visible('item-detail')
      await page.goBack()
      await expect(ui.field('result-R-12')).toBeFocused()
      await expect(ui.field('find-item')).toHaveValue('R-12')
      await ui.checkContext()
    })

    test('TP-18 revoking a delegate removes access but keeps the buyer’s booking', async ({
      page,
      isMobile,
    }) => {
      const ui = new Pilot(page, isMobile, convention)
      await ui.load()
      await ui.as('delegate')
      await ui.open('seats')
      await ui.absent('book')
      await ui.absent('withdraw')
      await ui.as('buyer')
      await ui.open('access')
      await ui.click('delegate')
      await ui.as('write')
      await ui.open('seats')
      await ui.click('release-one')
      await ui.as('delegate')
      await ui.click('book')
      await ui.visible('withdraw')
      await ui.as('buyer')
      await ui.open('access')
      await ui.click('delegate')
      await ui.as('delegate')
      await ui.open('seats')
      await ui.absent('withdraw')
      await ui.absent('book')
      await ui.as('buyer')
      await ui.visible('withdraw')
    })

    test('TP-20 an admin records a capacity measurement before raising the item limit', async ({
      page,
      isMobile,
    }) => {
      const ui = new Pilot(page, isMobile, convention)
      await ui.load()
      await ui.as('admin')
      await ui.open('settings')
      await ui.fill('customLimit', '1200')
      await ui.click('apply-limit')
      await ui.total('items', 1000)
      await ui.onScreen('measurement-error')
      await expect(ui.field('measurement')).toBeFocused()
      await ui.click('measurement')
      await ui.click('apply-limit')
      await ui.total('items', 1200)
      await ui.absent('measurement-error')
      await ui.as('write')
      await ui.total('source-items', 1200)
      await ui.absent('apply-limit')
    })
  })
}
