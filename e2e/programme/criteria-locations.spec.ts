import { expect } from '@playwright/test'
import { criterion, type View } from './criteria'
import type { Pilot } from './pilot'

async function correctDirections(u: Pilot, view: View) {
  await view('write', 'settings')
  await u.click('add-room')
  await u.fill('room-name', 'Room A')
  await u.fill('building', 'Elsewhere')
  await u.fill('access-info', 'Side entrance')
  await u.click('save-location')
  await u.open('release')
  await u.click('publish-all')
  await u.open('editor')
  await u.click('add-slot')
  await u.fill('slot-title', 'Other room')
  await u.select('slot-room', 'D')
  await u.click('slot-save')
  await u.open('release')
  await u.click('publish-all')
  await u.open('settings')
  await u.select('roomEdit', 'A')
  await u.fill('access-info', 'New lift')
  await u.click('save-location')
  await u.open('release')
  await u.click('publish-all')
  await u.open('copies')
  await u.click('notify-6')
  await view('attendee', 'programme')
  const table = await u.download('my-calendar')
  expect(table).toContain('W-17')
  await u.open('agenda')
  const notices: unknown = JSON.parse(await u.download('save-notices'))
  expect(notices).toMatchObject({
    items: [
      { version: 6, changes: expect.arrayContaining([expect.objectContaining({ item: 'W-17' })]) },
    ],
  })
  const saved = JSON.stringify(notices)
  expect(saved).toContain('New lift')
  expect(saved).not.toContain('North gate')
  expect(saved).not.toContain('Side entrance')
  await view('guest', 'copies')
  const data = await u.download('export-table')
  const rows = data.split('\n').filter((l) => l.split('\t')[5] === 'A')
  expect(rows.length).toBeGreaterThan(1)
  for (const r of rows) expect(r).toContain('New lift')
  expect(data.split('\n').find((l) => l.split('\t')[5] === 'D')).toContain('Side entrance')
  await u.open('venue')
  await u.page.locator('a[href="#/pilot/venue/D"]').first().click()
  await u.contains('Side entrance')
}

criterion(
  'P3-08',
  'remove stale directions and open the new route from the schedule',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    await u.contains('Remove like', 'detail-like')
    await view('write', 'settings')
    await u.click('add-room')
    await u.fill('room-name', 'Studio')
    await u.fill('building', 'East')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await u.move('D')
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.contains('Studio')
    await u.click('agenda-W-17')
    await u.contains('Studio', 'item-detail')
    await u.excludes('L0', 'item-detail')
    await u.excludes('Step-free', 'item-detail')
    await view('write', 'settings')
    await u.select('roomEdit', 'D')
    await u.fill('access-info', 'Lift 99')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await view('attendee', 'agenda')
    await u.contains('Studio')
    await u.click('agenda-W-17')
    await u.contains('Lift 99', 'item-detail')
  },
)

criterion(
  'P4-09',
  'publish missing and corrected directions on the same item link',
  async (u, view) => {
    await view('guest', 'item/W-17')
    const url = u.page.url()
    await view('write', 'settings')
    await u.click('add-room')
    await u.fill('room-name', 'Studio')
    await u.fill('building', 'East')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await u.move('D')
    await u.click('urgent')
    await view('guest', 'item/W-17')
    await u.contains('Studio', 'item-detail')
    await u.excludes('L0', 'item-detail')
    expect(u.page.url()).toBe(url)
    await view('write', 'settings')
    await u.select('roomEdit', 'D')
    await u.fill('access-info', 'Lift 99')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await view('guest', 'item/W-17')
    await u.contains('Lift 99', 'item-detail')
    expect(u.page.url()).toBe(url)
  },
)

criterion(
  'P6-03',
  'keep a namesake room out of the notice and export the corrected directions',
  correctDirections,
)

criterion(
  'S4-20',
  'follow a liked occurrence across floors and clear obsolete instructions',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    const url = u.page.url()
    await u.contains('Remove like', 'detail-like')
    await view('write', 'settings')
    await u.select('roomEdit', 'C')
    await u.fill('building', 'East')
    await u.fill('access-info', 'L3 North lift')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await u.move('C')
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.click('agenda-W-17')
    expect(u.page.url()).toBe(url)
    for (const txt of ['East', 'Room C', 'L3 North lift'] as const)
      await u.contains(txt, 'item-detail')
    await view('write', 'settings')
    await u.click('add-room')
    await u.fill('room-name', 'Studio')
    await u.fill('building', 'South')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await u.move('D')
    await u.click('urgent')
    await view('guest', 'item/W-17')
    await u.contains('Studio', 'item-detail')
    await u.excludes('L3 North lift', 'item-detail')
  },
)

criterion(
  'S4-21',
  'update copies for a route correction and issue the next door sign',
  async (u, view) => {
    await correctDirections(u, view)
    await view('write', 'release')
    await u.move('C')
    await u.click('urgent')
    await u.open('copies')
    await u.visible('sign-7')
    const sign = await u.download('door-sign')
    expect(sign).toContain('W-17')
    expect(sign).toContain('14:00 · A')
    expect(sign).toContain('14:30 → Room C')
    expect(sign).toContain('West lift')
  },
)

criterion(
  'F2-04',
  'require a transfer exception reason without bypassing room capacity',
  async (u, view) => {
    await view('head', 'settings')
    await u.select('approval', 'reason')
    await view('write', 'release')
    await u.select('validation', 'setup')
    await u.move('C')
    await u.fill('reason', '  ')
    if (u.usesPartnerFeed) await u.click('source-override')
    await u.field('urgent').click()
    await u.contains('Enter a reason')
    await u.fill('reason', 'Adjacent halls')
    await u.field('urgent').click()
    await u.contains('Adjacent halls')
    await u.select('validation', 'setup')
    await u.move('B')
    await u.disabled('urgent')
    await u.disabled('publish-all')
  },
)
