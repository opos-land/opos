import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'
import type { Pilot } from './pilot'

criterion(
  'S5-02',
  'keep independent ratings when the author adds and removes a like',
  async (u, view) => {
    for (const [actor, value] of [
      ['player', 2],
      ['attendee', 5],
    ] as const) {
      await view(actor, 'reviews')
      await u.select('pilot-rating', value)
      await u.click('save-rating')
      await u.contains(value + ' / 5')
    }
    for (const action of ['add', 'remove']) {
      await view('player', 'programme')
      await u.click('pilot-like')
      await u.open('agenda')
      if (action === 'add') await u.visible('channel-W-17')
      else await u.absent('channel-W-17')
      await u.open('reviews')
      await u.contains('2 / 5')
      await u.excludes('5 / 5')
      await view('attendee', 'reviews')
      await u.contains('5 / 5')
      await u.excludes('2 / 5')
    }
    await view('player', 'reviews')
    await u.select('pilot-rating', 3)
    await u.click('save-rating')
    await view('self', 'reviews')
    const scores = await u.text()
    expect(scores.match(/3 \/ 5/g)).toHaveLength(1)
    expect(scores.match(/5 \/ 5/g)).toHaveLength(1)
    await u.excludes('2 / 5')
  },
)
criterion('S5-04', 'show speakers only the saved score while the author edits', async (u, view) => {
  await view('attendee', 'reviews')
  await u.select('pilot-rating', 2)
  await u.click('save-rating')
  await u.select('pilot-rating', 4)
  await view('self', 'reviews')
  await u.contains('2 / 5')
  await u.excludes('4 / 5')
  await view('attendee', 'reviews')
  await expect(u.field('pilot-rating')).toHaveValue('4')
  await u.visible('rating-dirty')
  await u.select('pilot-rating', 2)
  await u.absent('rating-dirty')
  await u.select('pilot-rating', 4)
  await u.click('save-rating')
  await view('self', 'reviews')
  await u.contains('4 / 5')
})
criterion(
  'S5-09',
  'close rating writes at midnight and retain permitted reads',
  async (u, view) => {
    for (const edit of [false, true]) {
      if (edit) await fresh(u)
      await view('head', 'settings')
      await u.click('finish-edition')
      await u.click('close-edition')
      await view('attendee', 'reviews')
      if (edit) {
        await u.select('pilot-rating', 2)
        await u.click('save-rating')
        await u.contains('2 / 5')
      }
      await u.fill('rating-time', '2027-06-28T23:59')
      await u.click('set-rating-time')
      await u.select('pilot-rating', 5)
      await u.click('save-rating')
      await u.fill('rating-time', '2027-06-29T00:00')
      await u.click('set-rating-time')
      await u.absent('save-rating')
      await u.contains('5 / 5')
      await view('player', 'reviews')
      await u.absent('save-rating')
      await view('self', 'reviews')
      await u.contains('5 / 5')
    }
  },
)
criterion(
  'S5-15',
  'preserve a private score on interruption without disclosing the author',
  async (u, view) => {
    await view('attendee', 'reviews')
    await u.select('pilot-rating', 4)
    await u.click('save-rating')
    await view('write', 'reviews')
    await u.select('outcome', 'interrupted')
    await u.click('record-outcome')
    await view('self', 'reviews')
    await u.contains('4 / 5')
    await u.contains('Interrupted and incomplete', 'outcome-label')
    await u.excludes('Orbit')
    await view('guest', 'reviews')
    await u.excludes('4 / 5')
  },
)
criterion('B9-01', 'compare guest and unverified access in all three modes', async (u, view) => {
  for (const mode of ['author', 'edition', 'present']) {
    await view('write', 'reviews')
    await u.select('review-policy', mode)
    await view('guest', 'reviews')
    await u.absent('save-rating')
    await view('player', 'reviews')
    if (mode === 'author') await u.visible('save-rating')
    else await u.absent('save-rating')
  }
})
criterion('B9-02', 'distinguish edition verification from admission to W-17', async (u, view) => {
  await view('write', 'reviews')
  await u.select('proof-actor', 'attendee')
  await u.click('edition-check')
  await u.select('review-policy', 'edition')
  await view('attendee', 'reviews')
  await u.visible('save-rating')
  await view('write', 'reviews')
  await u.select('review-policy', 'present')
  await view('attendee', 'reviews')
  await u.absent('save-rating')
  await u.contains('Check in at W-17')
})
criterion('B9-03', 'limit walk-in evidence to its own occurrence', async (u, view) => {
  await view('write', 'release')
  await u.click('repeat')
  await u.click('publish-all')
  await view('write', 'reviews')
  await setClock(u, '06-21T17:00')
  await u.select('proof-actor', 'player')
  await u.select('review-policy', 'present')
  await u.click('check-walkin')
  await view('player', 'reviews')
  await u.visible('save-rating')
  await u.select('rating-item', 'W-18')
  await u.absent('save-rating')
  await u.contains('Admission has not been recorded')
  await view('head', 'settings')
  await u.click('grant-w')
  await view('door', 'door')
  await u.click('verify-w')
  await view('attendee', 'reviews')
  await u.select('rating-item', 'W-17')
  await u.visible('save-rating')
})
criterion('B9-04', 'require complete admission records for attendance rules', async (u, view) => {
  await view('write', 'reviews')
  await u.select('item-policy', 'present')
  await u.click('all-doors')
  for (const id of ['review-policy', 'item-policy'])
    await expect(u.field(id).locator('option[value="present"]')).toBeDisabled()
  await u.click('all-doors')
  await u.select('item-policy', 'present')
  await u.select('item-policy', 'inherit')
  await expect(u.field('item-policy')).toHaveValue('inherit')
})
criterion('B9-05', 'invalidate an unsaved score when eligibility tightens', async (u, view) => {
  await view('player', 'reviews')
  await u.select('pilot-rating', 2)
  await u.click('save-rating')
  await u.select('pilot-rating', 4)
  await view('write', 'reviews')
  await u.select('review-policy', 'present')
  await view('player', 'reviews')
  await u.absent('save-rating')
  await u.contains('2 / 5')
  await u.excludes('4 / 5')
})

async function setClock(u: Pilot, v: string) {
  await u.fill('rating-time', '2027-' + v)
  await u.click('set-rating-time')
}
criterion(
  'F9-06',
  'exercise every closing rule without closing the reporting channel',
  async (u, view) => {
    await view('write', 'reviews')
    for (const [mode, before, at] of [
      ['edition', '06-21T17:59', '06-21T18:00'],
      ['24', '06-22T17:59', '06-22T18:00'],
      ['3', '06-24T23:59', '06-25T00:00'],
      ['7', '06-28T23:59', '06-29T00:00'],
      ['14', '07-05T23:59', '07-06T00:00'],
      ['30', '07-21T23:59', '07-22T00:00'],
      ['custom', '07-11T23:59', '07-12T00:00'],
    ] as const) {
      await u.select('rating-closing', mode)
      if (mode === 'custom') {
        await u.fill('rating-date', '2027-07-11')
        await u.click('set-rating-date')
      }
      await setClock(u, before)
      await u.visible('save-rating')
      await setClock(u, at)
      await u.absent('save-rating')
      await u.visible('review-issue')
    }
    await u.click('review-issue')
    await u.visible('issue-send')
  },
)
