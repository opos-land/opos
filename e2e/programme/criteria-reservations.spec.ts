import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'B3-03',
  'reserve by badge and verify a single claim after a second lookup',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('release-one')
    await view('help', 'access')
    await u.fill('code-input', 'T-E')
    await u.click('lookup')
    await u.click('verify')
    await u.open('seats')
    await u.click('book')
    await u.contains('Seat confirmed')
    await u.open('access')
    await u.fill('code-input', 'T-E')
    await u.click('lookup')
    await u.click('verify')
    await u.open('seats')
    await u.absent('book')
    await u.contains('Seat confirmed')
    await view('write', 'seats')
    await u.total('count', 5)
    await u.total('queue', 0)
  },
)

criterion(
  'B3-04',
  'keep one calendar entry and a confirmed seat through like changes',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('release-one')
    await view('buyer', 'seats')
    await u.click('book')
    await u.contains('Seat confirmed')
    for (let i = 0; i < 3; i++) {
      await u.open('agenda')
      await u.visible('agenda-R-12')
      await u.contains('Seat confirmed')
      await u.open('programme')
      expect((await u.download('my-calendar')).match(/UID:R-12-/g)).toHaveLength(1)
      await u.open('programme')
      await u.contains(i === 1 ? 'Remove like' : 'Like this item', 'like-R-12')
      if (i < 2) await u.click('like-R-12')
    }
    await u.open('seats')
    await u.visible('withdraw')
  },
)

criterion(
  'B3-05',
  'disable a stale booking window and check external and free entry separately',
  async (u, view, popup) => {
    await view('write', 'seats')
    await u.click('release-one')
    const tab = await popup('client-player')
    await expect(tab.locator('#join')).toBeEnabled()
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-D')
    await u.select('event', 'cancel')
    await u.click('apply-event')
    await expect(tab.locator('#join')).toBeDisabled()
    await expect(tab.locator('output')).toContainText('Access ended')
    await tab.close()
    await view('player', 'item/L-09')
    await u.contains('Partner sign-up', 'item-detail')
    await u.absent('book')
    await u.open('item/P-02')
    await u.contains('No sign-up', 'item-detail')
    await u.absent('book')
  },
)

criterion(
  'B3-06',
  'freeze online withdrawal before the desk accepts the numbered roster',
  async (u, view, popup) => {
    await view('write', 'seats')
    await u.click('release-one')
    const tab = await popup('client-player')
    await tab.locator('#join').click()
    await expect(tab.locator('output')).toContainText('Seat confirmed')
    const back = tab.getByRole('button', { name: 'Withdraw request' })
    await expect(back).toBeEnabled()
    await u.click('second')
    await u.click('handover')
    await expect(back).toBeDisabled()
    await view('door', 'door')
    await u.click('ack')
    const copy = await u.download('paper-list')
    expect(copy).toContain('R-12 / 1')
    expect(copy).toContain('T-D')
    await tab.close()
  },
)
