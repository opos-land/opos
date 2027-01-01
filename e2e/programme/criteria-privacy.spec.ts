import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'S6-04',
  'remove reply details before sending an anonymous room accessibility report',
  async (u, view) => {
    await u.atStage(2)
    await view('guest', 'venue')
    await u.page.locator('a[href="#/pilot/venue/B"]').first().click()
    await u.click('venue-issue')
    await expect(u.field('issue-room')).toHaveValue('B')
    await u.select('issue-category', 'access')
    await u.select('issue-mode', 'email')
    await u.fill('issue-email', 'demo@example.test')
    await u.select('issue-mode', 'anonymous')
    await u.absent('issue-email')
    await u.click('issue-send')
    await u.visible('issue-receipt')
    await u.contains('Accessibility barrier')
    await u.contains('Room B')
    await u.excludes('W-17')
    await view('head', 'issues')
    await u.absent('reply-1')
    await u.absent('reveal-report-1')
    await u.excludes('demo@example.test')
    await u.contains('Accessibility barrier')
  },
)

criterion(
  'S6-12',
  'expire contact data while holding the disputed report and closing note',
  async (u, view) => {
    await view('guest', 'issues')
    await u.select('issue-mode', 'email')
    await u.fill('issue-email', 'person@example.test')
    await u.fill('issue-body', 'Complaint')
    await u.click('issue-send')
    await view('head', 'issues')
    await u.fill('case-note-1', 'Review pending')
    await u.click('case-resolve-1')
    await u.open('settings')
    await u.select('retention', 'reports')
    await u.select('report-kind', 'content')
    await u.fill('hold-owner', 'org')
    await u.fill('hold-reason', 'Dispute')
    await u.fill('hold-date', '2029-01-01')
    await u.click('hold-report-1')
    await u.click('after-30')
    await u.click('approve-expiry')
    await u.click('run-expiry')
    await u.open('issues')
    await u.absent('reply-1')
    await u.contains('Complaint')
    await u.contains('Review pending')
    await u.open('settings')
    await u.click('after-year')
    await u.click('approve-expiry')
    await u.click('run-expiry')
    await u.open('issues')
    await u.contains('Complaint')
    await u.contains('Review pending')
    await u.open('settings')
    await u.click('lift-report-1')
    await u.click('approve-expiry')
    await u.click('run-expiry')
    await u.open('issues')
    await u.excludes('Complaint')
    await u.excludes('Review pending')
  },
)

criterion(
  'B8-01',
  'separate the guardian booking reference from an order preview',
  async (u, view) => {
    await view('help', 'access')
    await u.select('desk-ticket', 'T-B')
    await u.click('verify')
    await u.click('guardian')
    await view('buyer', 'seats')
    await u.select('ticket', 'T-B')
    await u.open('issues')
    await u.select('issue-place', 'booking')
    await u.select('issue-mode', 'personal')
    await u.contains('T-B', 'issue-preview')
    await u.excludes('T-A', 'issue-preview')
    await u.open('seats')
    await u.select('ticket', 'link')
    await u.open('issues')
    await u.absent('issue-preview')
    await expect(u.field('issue-mode').locator('option[value="personal"]')).toHaveCount(0)
  },
)

criterion('F1-05', 'keep attendee exports out of room signs and ticket duties', async (u, view) => {
  await view('write', 'release')
  await u.move('C')
  await u.click('urgent')
  await view('door', 'copies')
  await u.absent('door-sign')
  await view('head', 'settings')
  await u.click('grant-w')
  await u.click('door-access')
  await view('door', 'copies')
  await u.visible('door-sign')
  for (const actor of ['door', 'tickets', 'partner'] as const) {
    await view(actor, 'copies')
    await u.absent('roster-export')
    await u.absent('draw-export')
    await u.absent('private-export')
    if (actor === 'tickets') {
      await u.contains('No access to this view')
      continue
    }
    const txt = await u.download('export-table')
    expect(txt).not.toMatch(/T-A\b|A01|W01/)
  }
})

criterion('F6-04', 'show revocation history without exposing private activity', async (u, view) => {
  await view('buyer', 'reviews')
  await u.select('pilot-rating', 3)
  await u.click('save-rating')
  await u.contains('3 / 5')
  await u.open('programme')
  await u.click('pilot-like')
  await u.contains('Remove like', 'pilot-like')
  await u.open('access')
  await u.contains('O2')
  await u.click('delegate')
  await u.click('delegate')
  const history = u.page
    .locator('section.section')
    .filter({ has: u.field('delegate') })
    .last()
  await expect(history).toContainText('Access granted')
  await expect(history).toContainText('Access revoked')
  await expect(history).not.toContainText(/3 \/ 5|Liked|W-17|O2|T-B/)
  await view('delegate', 'access')
  await u.absent('spend')
  await u.absent('delegate')
})
