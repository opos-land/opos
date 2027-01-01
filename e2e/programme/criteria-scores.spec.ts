import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'S5-06',
  'keep independent scores and speaker access after a title and room change',
  async (u, view) => {
    await view('write', 'release')
    await u.click('repeat')
    await u.click('publish-all')
    await view('attendee', 'reviews')
    await u.fill('rating-time', '2027-06-21T17:00')
    await u.click('set-rating-time')
    for (const [id, val] of [
      ['W-17', 3],
      ['W-18', 1],
    ] as const) {
      await u.select('rating-item', id)
      await u.select('pilot-rating', val)
      await u.click('save-rating')
    }
    await view('write', 'release')
    await u.fill('item-name', 'Title changed')
    await u.click('save-name')
    await u.move('C')
    await u.click('publish-all')
    for (const actor of ['attendee', 'self', 'manual', 'guest'] as const) {
      await view(actor, 'reviews')
      for (const [id, val] of [
        ['W-17', 3],
        ['W-18', 1],
      ] as const) {
        await u.select('rating-item', id)
        if (actor === 'attendee' || (actor === 'self' && id === 'W-17'))
          await u.contains(val + ' / 5')
        else await u.excludes(val + ' / 5')
      }
    }
  },
)

criterion(
  'S5-07',
  'open ratings at the published end to the second despite a pending move',
  async (u, view) => {
    for (const publish of [false, true] as const) {
      if (publish) {
        await fresh(u)
      }
      await view('write', 'reviews')
      await u.fill('rating-time', '2027-06-19T14:01')
      await u.click('set-rating-time')
      await u.open('release')
      await u.select('time', '14:30')
      await u.click('save-move')
      if (publish) await u.click('urgent')
      await view('attendee', 'reviews')
      for (const time of publish ? ['15:00', '15:29:59', '15:30'] : ['15:00']) {
        await u.fill('rating-time', '2027-06-19T' + time)
        await expect(u.field('rating-time')).toHaveValue('2027-06-19T' + time)
        await u.click('set-rating-time')
        if (publish && time !== '15:30') await u.absent('save-rating')
        else {
          await u.select('pilot-rating', 4)
          await u.click('save-rating')
          await u.contains('4 / 5')
        }
      }
    }
  },
)

criterion('S5-08', 'protect an existing score until the later published end', async (u, view) => {
  const clock = async (time: string) => {
    await u.fill('rating-time', '2027-06-19T' + time)
    await u.click('set-rating-time')
  }
  await view('attendee', 'reviews')
  await clock('15:05')
  await u.select('pilot-rating', 2)
  await u.click('save-rating')
  await view('write', 'release')
  await u.select('time', '15:30')
  await u.click('save-move')
  await u.click('urgent')
  await view('attendee', 'reviews')
  await u.absent('save-rating')
  await u.contains('2 / 5')
  await clock('16:30')
  await u.select('pilot-rating', 3)
  await u.click('save-rating')
  await view('self', 'reviews')
  await u.contains('3 / 5')
  await u.excludes('2 / 5')
})

criterion(
  'S5-12',
  'apply the same private rating window after five or fifty minutes',
  async (u, view) => {
    for (const start of ['14:05', '14:50'] as const) {
      if (start === '14:50') {
        await fresh(u)
      }
      await view('write', 'reviews')
      await u.click('average')
      await u.fill('rating-time', '2027-06-19T' + start)
      await u.click('set-rating-time')
      await u.select('outcome', 'interrupted')
      await u.click('record-outcome')
      await view('attendee', 'reviews')
      await u.absent('save-rating')
      await u.fill('rating-time', '2027-06-19T15:00')
      await u.click('set-rating-time')
      await u.select('pilot-rating', 2)
      await u.click('save-rating')
      await view('self', 'reviews')
      await u.contains('2 / 5')
      await u.contains('Interrupted and incomplete')
      await view('guest', 'reviews')
      await u.excludes('2 / 5')
      await u.contains('No public average or quality statistics')
      await view('write', 'reviews')
      await u.total('completed-runs', 0)
    }
    await fresh(u)
    await view('write', 'reviews')
    await u.total('completed-runs', 1)
  },
)

criterion(
  'S5-16',
  'let only the accepted speaker read feedback for a named or anonymous talk',
  async (u, view) => {
    for (const anon of [false, true] as const) {
      if (anon) {
        await fresh(u)
      }
      await view('candidate', 'people')
      if (anon) await u.click('no-name')
      await u.select('format', 'talk')
      await u.fill('why', 'My talk')
      await u.click('submit-proposal')
      await view('write', 'people')
      await u.click('accept-own')
      await u.open('release')
      await u.click('publish-all')
      await view('attendee', 'reviews')
      await u.select('rating-item', 'SUB-01')
      await u.fill('rating-time', '2027-06-20T18:05')
      await u.click('set-rating-time')
      await u.select('pilot-rating', 4)
      await u.click('save-rating')
      await view('candidate', 'reviews')
      await u.select('rating-item', 'SUB-01')
      await u.contains('4 / 5')
      await view('self', 'reviews')
      await u.select('rating-item', 'SUB-01')
      await u.excludes('4 / 5')
    }
  },
)

criterion(
  'S5-20',
  'separate deletion of a review author from removal of the speaker account',
  async (u, view) => {
    for (const who of ['attendee', 'candidate'] as const) {
      if (who === 'candidate') {
        await fresh(u)
      }
      await view('candidate', 'people')
      await u.fill('why', 'First')
      await u.click('submit-proposal')
      await view('write', 'people')
      await u.click('offer')
      await view('candidate', 'people')
      await u.click('accept-role')
      await view('write', 'release')
      await u.click('publish-all')
      for (const [actor, val] of [
        ['attendee', 2],
        ['player', 4],
      ] as const) {
        await view(actor, 'reviews')
        await u.select('pilot-rating', val)
        await u.click('save-rating')
      }
      await view('candidate', 'reviews')
      await u.contains('2 / 5')
      await u.contains('4 / 5')
      if (who === 'attendee') {
        await view('attendee', 'access')
        await u.click('delete-account')
        await view('candidate', 'reviews')
        await u.excludes('2 / 5')
        await u.contains('4 / 5')
      } else {
        await view('candidate', 'people')
        await u.click('unlink-speaker')
        await u.open('reviews')
        await u.excludes('2 / 5')
        await u.excludes('4 / 5')
        await view('self', 'reviews')
        await u.contains('2 / 5')
        await u.contains('4 / 5')
        await view('write', 'editor')
        await u.contains('W-17')
      }
    }
  },
)

criterion(
  'S5-24',
  'keep reporting open after cancellation or closure and with ratings off',
  async (u, view) => {
    for (const action of ['cancel', 'deadline', 'off'] as const) {
      if (action !== 'cancel') {
        await fresh(u)
      }
      await view('attendee', 'reviews')
      await u.select('pilot-rating', 3)
      await u.click('save-rating')
      if (action === 'cancel') {
        await view('write', 'release')
        await u.click('cancel-item')
        await u.click('confirm-cancel')
      }
      if (action === 'deadline') {
        await u.fill('rating-time', '2027-07-12T00:00')
        await u.click('set-rating-time')
      }
      if (action === 'off') {
        await view('write', 'reviews')
        await u.select('reviewMode', 'off')
      }
      await view('attendee', 'reviews')
      await u.absent('save-rating')
      await u.click('review-issue')
      await u.click('issue-send')
      await u.visible('issue-receipt')
      await view('guest', 'reviews')
      await u.click('review-issue')
      await u.click('issue-send')
      await u.visible('issue-receipt')
      await view('write', 'issues')
      await u.contains('2', 'issue-count-1')
      await u.excludes('3 / 5', 'issue-inbox')
      if (action === 'off') {
        await view('write', 'reviews')
        await u.select('reviewMode', 'private')
      }
      await view('attendee', 'reviews')
      await u.contains('3 / 5')
      await view('self', 'reviews')
      await u.contains('3 / 5')
      await expect(u.page.getByText('3 / 5', { exact: true })).toHaveCount(1)
    }
  },
)

criterion(
  'S5-26',
  'keep two accounts private through closure and approved expiry',
  async (u, view) => {
    for (const [actor, val] of [
      ['attendee', 2],
      ['write', 5],
    ] as const) {
      await view(actor, 'reviews')
      await u.select('rating-item', 'P-02')
      await u.select('pilot-rating', val)
      await u.click('save-rating')
      await u.contains(val + ' / 5')
      await u.excludes(7 - val + ' / 5')
    }
    await view('player', 'reviews')
    await u.select('rating-item', 'P-02')
    await u.excludes(' / 5')
    await u.fill('rating-time', '2027-06-29T00:00')
    await u.click('set-rating-time')
    for (const [actor, val] of [
      ['attendee', 2],
      ['write', 5],
    ] as const) {
      await view(actor, 'reviews')
      await u.select('rating-item', 'P-02')
      await u.contains(val + ' / 5')
      await u.excludes(7 - val + ' / 5')
      await u.absent('save-rating')
    }
    await view('head', 'settings')
    await u.click('finish-edition')
    await u.click('close-edition')
    await u.select('retention', 'reviews')
    await u.fill('retention-owner', 'org')
    await u.fill('retention-date', '2027-07-01')
    await u.click('set-retention')
    await u.fill('review-date', '2027-07-01')
    await u.click('run-calendar')
    await u.click('retention-approved')
    await u.click('expire-data')
    await u.visible('expired-reviews')
    await view('attendee', 'reviews')
    await u.select('rating-item', 'P-02')
    await u.excludes('2 / 5')
  },
)
