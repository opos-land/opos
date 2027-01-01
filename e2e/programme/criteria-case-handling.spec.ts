import { expect } from '@playwright/test'
import { criterion, fresh, type View } from './criteria'
import type { Pilot } from './pilot'

async function advanceReports(u: Pilot, view: View, days: 30 | 90) {
  await view('head', 'settings')
  await u.select('retention', 'reports')
  await u.click('after-' + days)
  await u.click('approve-expiry')
  await u.click('run-expiry')
}

criterion(
  'S6-05',
  'resolve and reject with and without notes without changing the item or rating',
  async (u, view) => {
    for (const state of ['resolve', 'reject']) {
      for (const note of [false, true]) {
        if (note || state === 'reject') await fresh(u)
        await view('player', 'reviews')
        await u.select('pilot-rating', '4')
        await u.click('save-rating')
        await view('guest', 'issues')
        await u.fill('issue-body', 'Light')
        await u.click('issue-send')
        await view('write', 'issues')
        await u.click('case-start-1')
        if (note) await u.fill('case-note-1', 'Checked by staff')
        const action = 'case-' + state + '-1'
        await u.click(action)
        await u.disabled(action)
        await u.contains(state === 'resolve' ? 'Resolved' : 'Rejected', 'issue-inbox')
        if (note) await u.contains('Checked by staff', 'issue-inbox')
        await view('player', 'reviews')
        await u.contains('4 / 5')
        await view('guest', 'item/W-17')
        await u.contains('14:00', 'item-detail')
        await u.contains('Room A', 'item-detail')
        await u.excludes('Cancelled', 'item-detail')
      }
    }
  },
)

criterion('S6-11', 'flag only the inactive open report after ninety days', async (u, view) => {
  await view('guest', 'issues')
  await u.fill('issue-body', 'First')
  await u.click('issue-send')
  await u.click('issue-new')
  await u.fill('issue-body', 'Other')
  await u.click('issue-send')
  await view('head', 'settings')
  await u.click('finish-edition')
  await u.click('close-edition')
  await advanceReports(u, view, 30)
  await u.open('issues')
  await u.click('case-start-2')
  await advanceReports(u, view, 30)
  await u.open('issues')
  await u.absent('review-case-1')
  await u.absent('review-case-2')
  await advanceReports(u, view, 30)
  await u.open('issues')
  await u.visible('review-case-1')
  await u.absent('review-case-2')
  await u.visible('case-resolve-1')
  await u.visible('case-resolve-2')
})

criterion(
  'B8-03',
  'attach a booking reference only to a verified report without account history',
  async (u, view) => {
    await view('attendee', 'issues')
    await u.select('issue-place', 'booking')
    await u.fill('issue-body', 'General')
    await u.click('issue-send')
    await u.click('issue-new')
    await u.select('issue-place', 'booking')
    await u.select('issue-mode', 'personal')
    await u.fill('issue-body', 'Personal')
    await u.click('issue-send')
    await u.absent('issue-history')
    await view('head', 'issues')
    await u.absent('detach-source-1')
    await u.visible('detach-source-2')
    await u.contains('W01', 'issue-inbox')
    await u.absent('reveal-report-2')
  },
)

criterion(
  'B8-06',
  'expire a private reference independently of its booking or an earlier source loss',
  async (u, view) => {
    for (const detached of [false, true]) {
      if (detached) await fresh(u)
      await view('attendee', 'issues')
      await u.select('issue-place', 'booking')
      await u.select('issue-mode', 'personal')
      await u.fill('issue-body', 'Missing')
      await u.click('issue-send')
      await view('head', 'issues')
      await u.contains('W01', 'issue-inbox')
      if (detached) {
        await u.click('detach-source-1')
        await u.excludes('W01', 'issue-inbox')
      }
      await u.click('case-resolve-1')
      await advanceReports(u, view, 90)
      await u.open('issues')
      await u.excludes('W01', 'issue-inbox')
      await u.absent('detach-source-1')
      await u.contains('Missing', 'issue-inbox')
      await view('attendee', 'agenda')
      await u.visible('agenda-W-17')
      await u.contains('Seat confirmed')
    }
  },
)

criterion(
  'F10-03',
  'correct the reply address and relay an answer without disclosing contact details',
  async (u, view) => {
    await view('attendee', 'issues')
    await u.select('issue-mode', 'email')
    await u.fill('issue-email', 'bad')
    await u.fill('issue-body', 'Light')
    await u.click('issue-send')
    await expect(u.field('issue-body')).toHaveValue('Light')
    await u.fill('issue-email', 'x@example.test')
    await u.click('issue-send')
    await u.visible('issue-receipt')
    await u.excludes('x@example.test', 'issue-receipt')
    await u.absent('issue-history')
    await view('write', 'issues')
    await u.absent('reveal-report-1')
    await u.fill('reply-1', 'Good')
    await u.click('send-reply-1')
    await u.click('decision-confirm')
    await u.contains('Good', 'issue-inbox')
    await u.excludes('x@example.test', 'issue-inbox')
    await view('attendee', 'issues')
    await u.absent('issue-history')
  },
)
