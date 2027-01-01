import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'S1-20',
  'distinguish namesakes and return focus from personal contact history',
  async (u, view) => {
    await view('head', 'operations')
    await u.select('op-area', 'directory')
    await u.click('x-show-1')
    await u.as('write')
    await u.excludes('first@example.test')
    for (const id of ['show-2', 'hide-2', 'history-2', 'return-2']) {
      const el = u.field('x-' + id)
      await el.focus()
      await el.press('Enter')
      if (id === 'show-2') {
        await u.contains('second@example.test')
        await u.excludes('first@example.test')
      }
      if (id === 'hide-2') await u.excludes('second@example.test')
      if (id === 'history-2') {
        await u.contains('TP-09 · Programme editor · W-17/2', 'my-access')
        await u.excludes('head', 'my-access')
      }
    }
    await expect(u.field('x-show-2')).toBeFocused()
    await u.onScreen('x-show-2')
  },
)

criterion(
  'S1-13',
  'show invitation context and grant access only after acceptance',
  async (u, view) => {
    for (const state of ['decline', 'expire', 'accept']) {
      if (state !== 'decline') await fresh(u)
      await view('candidate', 'operations')
      await u.select('op-area', 'invitations')
      for (const text of ['A / E1', 'candidate@example.test', 'Host', 'Sat 14:00', 'Pending'])
        await u.contains(text, 'invitation')
      await u.absent('x-my-items')
      if (state === 'expire') await u.as('write')
      await u.click('x-' + state)
      await u.as('candidate')
      await u.contains(
        state === 'accept' ? 'Accepted' : state === 'expire' ? 'Expired' : 'Declined',
        'invitation',
      )
      if (state === 'accept') await u.visible('x-my-items')
      else await u.absent('x-my-items')
    }
  },
)

criterion(
  'F5-03',
  'confirm the accepted appearance time separately from invitation acceptance',
  async (u, view) => {
    for (const actor of ['manual', 'self', 'candidate'] as const) {
      await view(actor, 'operations')
      await u.select('op-area', 'invitations')
      await u.absent('x-my-items')
      await u.click('x-accept')
      await u.click('x-my-items')
      await u.contains('Time pending', 'my-items')
      await u.excludes('W-18', 'my-items')
      await u.click('x-confirm-time')
      await u.contains('Time confirmed', 'my-items')
      await u.absent('x-confirm-time')
    }
    await u.as('write')
    await u.contains('W-18 · Pending', 'other-run')
  },
)

criterion(
  'S2-11',
  'preserve both receipts and one application through a returned revision',
  async (u, view) => {
    await view('candidate', 'operations')
    await u.select('op-area', 'revisions')
    await u.click('x-correction')
    await u.absent('revisionText')
    await u.as('write')
    await u.click('x-return')
    await u.as('candidate')
    await u.fill('revisionText', 'Revised map')
    await u.click('x-resubmit')
    await u.contains('1 application', 'revision-status')
    await u.contains('Await review', 'revision-status')
    await u.contains('v1 · Original map', 'receipts')
    await u.contains('v2 · Revised map', 'receipts')
    await u.as('write')
    await u.contains('Review revision', 'revision-status')
    await u.contains('v2 · Revised map', 'receipts')
  },
)

criterion(
  'S2-12',
  'time each revision from issue and keep general intake closed',
  async (u, view) => {
    for (const day of ['09', '11']) {
      if (day === '11') await fresh(u)
      await view('write', 'operations')
      await u.select('op-area', 'revisions')
      await u.select('issueDay', day)
      await u.click('x-return')
      const deadline = '2027-06-' + (Number(day) + 7) + ' 12:00 Europe/Warsaw'
      await u.contains(deadline)
      await u.as('candidate')
      await u.contains(deadline)
      await u.select('revisionClock', 'before')
      await u.disabled('x-new-application')
      await u.fill('revisionText', 'Only this one')
      await u.click('x-resubmit')
      await u.contains('Only this one', 'receipts')
      await u.disabled('x-new-application')
    }
  },
)

criterion(
  'S2-24',
  'keep an overdue correction once and clear it after a valid extension',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'revisions')
    await u.click('x-return')
    await u.as('candidate')
    await u.fill('revisionText', 'Final revision')
    await u.select('revisionClock', 'before')
    await expect(u.field('x-resubmit')).toBeEnabled()
    for (const instant of ['at', 'after']) {
      await u.select('revisionClock', instant)
      await u.disabled('x-resubmit')
      await u.contains('Role accepted', 'revision-status')
      await u.as('write')
      await u.total('overdue', 1)
      if (instant === 'after') await u.click('x-extend')
      await u.as('candidate')
    }
    await u.click('x-resubmit')
    await u.absent('x-resubmit')
    await u.as('write')
    await u.total('overdue', 0)
    await u.contains('Final revision', 'receipts')
    await u.absent('x-extend')
  },
)

criterion(
  'S5-23',
  'retain only continuous recipients when scores and cast both change',
  async (u, view) => {
    await view('attendee', 'operations')
    await u.select('op-area', 'sharing')
    await u.select('score', '4')
    await u.click('x-save-score')
    for (const actor of ['self', 'candidate'] as const) {
      await u.as(actor)
      await u.contains('4 / 5', 'received')
    }
    await u.as('write')
    await u.click('x-replace')
    await u.as('candidate')
    await u.excludes('4 / 5', 'received')
    await u.as('attendee')
    await u.select('score', '5')
    await u.click('x-save-score')
    await u.as('self')
    await u.contains('5 / 5', 'received')
    await u.as('manual')
    await u.excludes('5 / 5', 'received')
    await u.as('player')
    await u.select('score', '3')
    await u.click('x-save-score')
    await u.as('manual')
    await u.contains('3 / 5', 'received')
    await u.excludes('5 / 5', 'received')
    await u.as('attendee')
    await u.click('x-share-manual')
    await u.click('x-confirm')
    await u.as('manual')
    await u.contains('5 / 5', 'received')
    await u.as('candidate')
    await u.contains('No scores', 'received')
  },
)

criterion(
  'S5-27',
  'keep author-only scores private through manual linking and relinking',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'sharing')
    await u.click('x-unassigned')
    await u.as('attendee')
    await u.click('x-save-score')
    await u.contains('Only you', 'audience')
    await u.as('write')
    await u.click('x-connect')
    await u.as('attendee')
    await u.select('score', 5)
    await u.click('x-save-score')
    await u.as('manual')
    await u.contains('No scores', 'received')
    await u.as('attendee')
    await u.click('x-share-manual')
    await u.click('x-confirm')
    await u.as('manual')
    await u.contains('5 / 5', 'received')
    await u.as('write')
    await u.click('x-disconnect')
    await u.click('x-connect')
    await u.as('manual')
    await u.contains('No scores', 'received')
  },
)
