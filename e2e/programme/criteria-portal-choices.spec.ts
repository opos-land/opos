import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'P4-11',
  'replace and disable the organiser contact on a cancelled item without releasing a draft',
  async (u, view) => {
    await view('head', 'issues')
    await u.select('issue-channel', 'contact')
    await u.fill('contact-address', 'org@example.test')
    await view('write', 'release')
    await u.fill('item-name', 'Private')
    await u.click('save-name')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('guest', 'item/W-17')
    await u.contains('Cancelled', 'item-detail')
    await u.click('item-issue')
    await u.contains('org@example.test', 'issue-contact')
    await u.absent('issue-send')
    await view('head', 'issues')
    await u.fill('contact-address', 'next@example.test')
    await view('guest', 'item/W-17')
    await u.excludes('Private', 'item-detail')
    await u.click('item-issue')
    await u.contains('next@example.test', 'issue-contact')
    await view('head', 'issues')
    await u.select('issue-channel', 'off')
    await view('guest', 'item/W-17')
    await u.absent('item-issue')
    await u.excludes('Private')
  },
)

criterion(
  'P4-12',
  'keep namesakes distinct and remove withdrawn public profile data',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('Twin', 'a@example.test')
    await u.addSpeaker('Twin', 'b@example.test')
    await u.open('release')
    await u.click('publish-all')
    await view('guest', 'programme')
    expect(await u.text()).toMatch(/Twin.*Twin/s)
    await u.excludes('a@example.test')
    await u.excludes('b@example.test')
    await u.open('operations')
    await u.select('op-area', 'contacts')
    await view('self', 'operations')
    await u.contains('Biography', 'account')
    await u.click('x-unname')
    await view('guest', 'operations')
    await u.contains('Anon', 'credit')
    await u.excludes('Legal', 'credit')
    await u.absent('profile')
    await u.absent('photo')
    await u.excludes('@', 'credit')
  },
)

criterion(
  'P5-01',
  'show visitors only totals and start a personal schedule without a ticket',
  async (u, view) => {
    await view('guest', 'programme')
    await u.contains('Likes')
    await u.absent('pilot-like')
    await u.absent('go-agenda')
    await view('candidate', 'agenda')
    await u.contains('Like an item')
    await u.absent('agenda-W-17')
  },
)

criterion(
  'P5-08',
  'preserve the like and update a conflict and directions only after publication',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    const url = u.page.url()
    await view('attendee', 'programme')
    await u.click('like-P-02')
    await u.open('agenda')
    await u.visible('overlap-W-17')
    await u.visible('overlap-P-02')
    await view('write', 'release')
    await u.move()
    await view('attendee', 'agenda')
    await u.contains('14:00')
    await view('write', 'release')
    await u.click('urgent')
    await view('attendee', 'agenda')
    await u.contains('14:30')
    await u.visible('overlap-W-17')
    await u.visible('overlap-P-02')
    await u.click('agenda-W-17')
    await u.contains('West lift', 'item-detail')
    await u.contains('14:00', 'item-detail')
    expect(u.page.url()).toBe(url)
    await view('guest', 'programme')
    expect(await u.text()).toMatch(/Likes\s+1/)
  },
)

criterion(
  'P5-10',
  'withdraw a cancelled like without affecting a repeat or another account',
  async (u, view) => {
    await view('head', 'issues')
    await u.select('issue-channel', 'contact')
    await u.fill('contact-address', 'org@example.test')
    await view('write', 'release')
    await u.click('repeat')
    await u.click('publish-all')
    await view('player', 'programme')
    await u.click('pilot-like')
    await u.click('like-W-18')
    await u.click('like-P-02')
    await u.open('agenda')
    await u.visible('overlap-W-17')
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('guest', 'item/W-17')
    await u.contains('Cancelled', 'item-detail')
    await u.click('item-issue')
    await u.contains('org@example.test', 'issue-contact')
    await u.absent('issue-send')
    await view('player', 'agenda')
    await u.absent('overlap-W-17')
    await u.visible('agenda-W-18')
    await u.click('agenda-W-17')
    await u.click('detail-like')
    await u.click('remove-final')
    await u.open('agenda')
    await u.absent('agenda-W-17')
    await u.visible('agenda-W-18')
    await view('attendee', 'agenda')
    await u.click('agenda-W-17')
    await u.visible('detail-like')
  },
)

criterion(
  'F4-01',
  'report the selected destination while keeping the original room action',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    await u.click('detail-room')
    await u.click('accessible-only')
    await u.select('to-node', 'B')
    await u.contains('Room A', 'current-room-issue')
    await u.contains('Room B', 'venue-issue')
    await u.click('venue-issue')
    await expect(u.field('issue-room')).toHaveValue('B')
    await u.select('issue-mode', 'account')
    await u.click('issue-send')
    await view('write', 'issues')
    await u.contains('Room B', 'issue-inbox')
  },
)

criterion(
  'F4-02',
  'return to the original occurrence after finding no step-free route',
  async (u, view) => {
    await view('guest', 'item/L-09')
    await u.field('detail-room').press('Enter')
    await u.click('accessible-only')
    await u.visible('no-way')
    await u.contains('Room B')
    await u.contains('Stairs only')
    await u.page.goBack()
    await u.page.waitForURL(/item\/L-09$/)
    await u.contains('L-09', 'item-detail')
  },
)
