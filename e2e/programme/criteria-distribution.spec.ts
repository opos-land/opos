import { expect, test } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'P6-02',
  'compare the urgent release with the original link, schedule and public files',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    const url = u.page.url()
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('attendee', 'item/W-17')
    await u.contains('14:00', 'item-detail')
    await u.contains('14:30', 'item-detail')
    expect(u.page.url()).toBe(url)
    await u.open('agenda')
    await u.contains('14:30')
    await u.open('copies')
    await u.contains('v4')
    const table = await u.download('export-table')
    expect(table).toContain('14:30')
    expect(table).not.toContain('Internal draft')
    const copy = await u.download('export-public')
    expect(copy).toContain('W-17')
    expect(copy).not.toContain('Internal draft')
    await u.expectOnlyMove()
    expect(JSON.parse(copy) as unknown).toMatchObject({
      version: 4,
      changes: [{ changes: [{ item: 'W-17' }] }],
    })
  },
)

criterion(
  'P6-04',
  'keep the latest move time through an unrelated third publication',
  async (u, view) => {
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await u.select('room', 'A')
    await u.select('time', '15:00')
    await u.click('save-move')
    await u.click('urgent')
    if (u.usesPartnerFeed) await u.click('source-override')
    await u.click('selective')
    await view('guest', 'item/W-17')
    await u.contains('15:00', 'item-detail')
    await u.contains('Room A', 'item-detail')
    await u.contains('12:05', 'item-detail')
    await u.open('copies')
    await u.contains('12:04')
    await u.contains('12:05')
    await u.contains('12:06')
  },
)

criterion(
  'P6-05',
  'check the cancellation sign, contact and notice without cancelling the repeat',
  async (u, view) => {
    await view('head', 'issues')
    await u.select('issue-channel', 'contact')
    await u.fill('contact-address', 'org@example.test')
    await view('write', 'release')
    await u.click('repeat')
    await u.click('publish-all')
    await view('attendee', 'programme')
    await u.click('like-W-18')
    await u.open('agenda')
    await u.select('channel-W-17', 'portal')
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await u.open('copies')
    const sign = await u.download('door-sign')
    expect(sign).toContain('W-17')
    expect(sign).toContain('Cancelled')
    await u.contains('Cancelled')
    await u.visible('sign-5')
    await u.click('notify-5')
    await view('guest', 'item/W-17')
    await u.contains('Cancelled', 'item-detail')
    await u.click('item-issue')
    await u.contains('org@example.test', 'issue-contact')
    await u.absent('issue-send')
    await view('attendee', 'agenda')
    await u.visible('agenda-W-17')
    await u.contains('Cancelled', 'notice-5')
    await u.open('item/W-18')
    await u.excludes('Cancelled', 'item-detail')
  },
)

criterion(
  'P6-06',
  'update both schedules but deliver only the requested reminder',
  async (u, view) => {
    await view('player', 'programme')
    await u.click('pilot-like')
    await view('attendee', 'agenda')
    await u.select('channel-W-17', 'portal')
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.contains('14:30')
    await u.click('deliver-W-17')
    await u.visible('delivered-W-17')
    await view('player', 'agenda')
    await u.contains('14:30')
    await u.absent('deliver-W-17')
    await u.absent('delivered-W-17')
    await view('guest', 'programme')
    await u.absent('go-agenda')
    await u.absent('pilot-like')
  },
)

criterion('P6-08', 'suppress past and paused work across renewed consent', async (u, view) => {
  await view('attendee', 'agenda')
  await view('write', 'release')
  await u.move()
  await u.click('urgent')
  await view('attendee', 'agenda')
  await u.select('channel-W-17', 'portal')
  await u.absent('deliver-W-17')
  await view('write', 'release')
  await u.select('room', 'A')
  await u.select('time', '15:00')
  await u.click('save-move')
  await u.click('urgent')
  await view('attendee', 'agenda')
  await u.visible('deliver-W-17')
  await u.select('channel-W-17', 'off')
  await u.select('channel-W-17', 'portal')
  await u.absent('deliver-W-17')
  await view('write', 'release')
  await u.select('room', 'C')
  await u.select('time', '15:30')
  await u.click('save-move')
  await u.click('urgent')
  await view('attendee', 'agenda')
  await u.click('deliver-W-17')
  await u.contains('v6', 'delivered-W-17')
  await u.absent('deliver-W-17')
})

criterion(
  'P6-09',
  'scope the dated notice file and saved copy to the requesting account',
  async (u, view) => {
    await view('attendee', 'agenda')
    await u.select('channel-W-17', 'portal')
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await u.open('copies')
    await u.click('notify-4')
    await view('attendee', 'agenda')
    const notices = await u.download('save-notices')
    expect(notices).toContain('A/E1')
    expect(notices).toContain('Europe/Warsaw')
    expect(notices).toContain('West lift')
    expect(notices).toContain('W-17')
    expect(notices).not.toContain('P-02')
    expect(JSON.parse(notices) as unknown).toMatchObject({
      items: [{ version: 4, changes: [{ item: 'W-17' }] }],
    })
    await u.visible('saved-notice')
    await view('rival', 'agenda')
    await u.absent('saved-notice')
    await u.absent('save-notices')
  },
)

criterion(
  'P6-20',
  'time the public change, personal schedule and staff handover after a repeated import',
  async (u, view) => {
    await view('write', 'import')
    await u.click('preview')
    await u.click('stage-rows')
    await u.click('preview')
    await u.disabled('stage-rows')
    await u.open('release')
    await u.fill('item-name', 'Corrected')
    await u.click('save-name')
    await u.click('publish-all')
    await view('player', 'item/W-17')
    await u.contains('Corrected', 'item-detail')
    await u.click('detail-like')
    await u.select('channel-W-17', 'portal')
    await view('write', 'release')
    await u.move()
    await test.step('Publish the move and read it on the public link', async () => {
      await u.click('urgent')
      await view('guest', 'item/W-17')
      await u.contains('14:30', 'item-detail')
    })
    await test.step('Verify the personal plan and pending notice', async () => {
      await view('player', 'agenda')
      await u.contains('14:30')
      await u.visible('deliver-W-17')
      await u.excludes('Seat confirmed')
    })
    await test.step('Confirm the replacement at the old door', async () => {
      await view('write', 'copies')
      await u.visible('sign-5')
      await u.click('sign-5')
      await u.disabled('sign-5')
    })
    await view('player', 'reviews')
    await expect(u.field('pilot-rating')).toHaveValue('')
  },
)

criterion(
  'P6-22',
  'preserve a pending portal notice when email consent changes',
  async (u, view) => {
    await view('attendee', 'agenda')
    await u.select('channel-W-17', 'email')
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.select('channel-W-17', 'portal')
    await u.select('channel-W-17', 'email')
    await u.click('deliver-W-17')
    await u.contains('Portal only', 'delivered-W-17')
    await view('write', 'release')
    await u.select('room', 'A')
    await u.select('time', '15:00')
    await u.click('save-move')
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.click('deliver-W-17')
    await u.contains('Portal and email', 'delivered-W-17')
    await u.open('programme')
    await u.click('pilot-like')
    await u.click('pilot-like')
    await u.open('agenda')
    await expect(u.field('channel-W-17')).toHaveValue('off')
  },
)
