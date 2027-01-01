import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'F9-01',
  'enable review features independently and restore eligibility inheritance',
  async (u, view) => {
    await view('write', 'reviews')
    for (const id of ['average', 'speaker-feedback', 'public-feedback'] as const)
      await expect(u.field(id)).not.toBeChecked()
    await u.disabled('public-feedback')
    for (const id of ['average', 'speaker-feedback'] as const) {
      await u.click(id)
      await expect(u.field(id)).toBeChecked()
      await u.click(id)
    }
    await view('head', 'settings')
    await u.click('moderator')
    await view('write', 'reviews')
    await u.click('public-feedback')
    await expect(u.field('public-feedback')).toBeChecked()
    await u.select('format-policy', 'edition')
    await u.select('item-policy', 'author')
    await view('player', 'reviews')
    await u.visible('save-rating')
    await view('write', 'reviews')
    await u.select('item-policy', 'inherit')
    await view('player', 'reviews')
    await u.absent('save-rating')
    await view('write', 'reviews')
    await u.select('format-policy', 'inherit')
    await view('player', 'reviews')
    await u.visible('save-rating')
  },
)

criterion(
  'F9-02',
  'separate private and moderated comments with and without a public name',
  async (u, view) => {
    for (const hide of [false, true] as const) {
      if (hide) {
        await fresh(u)
      }
      await view('head', 'settings')
      await u.click('moderator')
      await view('write', 'reviews')
      await u.click('speaker-feedback')
      await view('attendee', 'reviews')
      await u.select('pilot-rating', 4)
      await u.fill('pilot-comment', 'For speaker')
      if (!hide) await u.click('pilot-hide')
      await u.click('save-rating')
      await view('self', 'reviews')
      await u.contains('For speaker')
      await u.contains(hide ? 'Anonymous' : 'Orbit')
      await view('write', 'reviews')
      await u.click('public-feedback')
      await u.absent('approve-comment')
      await view('guest', 'reviews')
      await u.excludes('For speaker')
      await view('attendee', 'reviews')
      await u.click('pilot-only')
      await u.fill('pilot-comment', 'For public')
      await u.click('save-rating')
      await view('guest', 'reviews')
      await u.excludes('For public')
      await view('write', 'reviews')
      await u.click('approve-comment')
      await view('guest', 'reviews')
      await u.contains('For public')
      await u.contains(hide ? 'Anonymous' : 'Orbit')
    }
  },
)

criterion(
  'F9-03',
  'limit a referral to the original text until the case closes',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('moderator')
    await view('write', 'reviews')
    await u.click('public-feedback')
    await view('attendee', 'reviews')
    await u.select('pilot-rating', 4)
    await u.fill('pilot-comment', 'Initial version')
    await u.click('save-rating')
    await view('write', 'reviews')
    await u.click('approve-comment')
    await view('guest', 'reviews')
    await u.click('report-review')
    await view('write', 'reviews')
    await u.click('refer-report')
    await view('attendee', 'reviews')
    await u.fill('pilot-comment', 'Changed content')
    await u.click('save-rating')
    await view('admin', 'reviews')
    await u.contains('Initial version')
    await u.excludes('Changed content')
    await u.click('inspect-report')
    await u.visible('report-account')
    await view('write', 'reviews')
    await u.click('close-report-0')
    await view('admin', 'reviews')
    await u.absent('inspect-report')
    await u.excludes('Initial version')
  },
)

criterion(
  'F9-05',
  'preserve reported content through pauses and suppress it after interruption or cancellation',
  async (u, view) => {
    for (const end of ['interrupted', 'cancel'] as const) {
      if (end === 'cancel') {
        await fresh(u)
      }
      await view('head', 'settings')
      await u.click('moderator')
      await view('write', 'reviews')
      await u.click('public-feedback')
      await u.click('average')
      await view('attendee', 'reviews')
      await u.select('pilot-rating', 4)
      await u.fill('pilot-comment', 'For public')
      await u.click('save-rating')
      await view('write', 'reviews')
      await u.click('approve-comment')
      await view('guest', 'reviews')
      await u.click('report-review')
      await view('write', 'reviews')
      await u.select('outcome', 'paused')
      await u.click('record-outcome')
      await view('guest', 'reviews')
      await u.excludes('For public')
      await view('write', 'reviews')
      await u.select('outcome', 'completed')
      await u.click('record-outcome')
      await view('guest', 'reviews')
      await u.contains('For public')
      await view('write', 'reviews')
      if (end === 'cancel') {
        await u.open('release')
        await u.click('cancel-item')
        await u.click('confirm-cancel')
        await u.open('reviews')
      } else {
        await u.select('outcome', 'interrupted')
        await u.click('record-outcome')
      }
      await u.visible('refer-report')
      await view('guest', 'reviews')
      await u.excludes('For public')
      await u.excludes('4 / 5')
      await view('self', 'reviews')
      await u.contains('4 / 5')
      await u.contains(
        end === 'cancel' ? 'Cancelled' : 'Interrupted and incomplete',
        'outcome-label',
      )
    }
  },
)
