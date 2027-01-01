import { expect } from '@playwright/test'
import { criterion, fresh, type View } from './criteria'
import type { Pilot } from './pilot'

async function linkAfterRating(u: Pilot, view: View) {
  await view('write', 'reviews')
  await u.click('speaker-feedback')
  await view('attendee', 'reviews')
  await u.select('pilot-rating', '4')
  await u.fill('pilot-comment', 'For speakers')
  await u.click('save-rating')
  await view('write', 'people')
  await u.addSpeaker('Guest', 'guest@example.test')
  await u.click('invite')
  await view('manual', 'people')
  await u.click('claim')
  await u.open('reviews')
  await u.excludes('For speakers')
  await view('attendee', 'reviews')
  await u.select('pilot-rating', '5')
  await u.click('save-rating')
  await view('manual', 'reviews')
  await u.excludes('For speakers')
  await u.excludes('5 / 5')
  await view('attendee', 'reviews')
}

criterion(
  'S5-05',
  'keep unsaved scores local to the author and occurrence across language changes',
  async (u, view) => {
    await view('attendee', 'reviews')
    await u.select('pilot-rating', '4')
    await u.open('operations')
    await u.select('op-area', 'contacts')
    await u.field('x-language').press('Enter')
    await expect(u.page.locator('html')).toHaveAttribute('lang', 'pl')
    await u.open('reviews')
    await expect(u.field('pilot-rating')).toHaveValue('4')
    await u.open('operations')
    await u.field('x-language').press('Enter')
    await u.open('programme')
    await view('player', 'reviews')
    await expect(u.field('pilot-rating')).toHaveValue('')
    await view('attendee', 'reviews')
    await expect(u.field('pilot-rating')).toHaveValue('4')
    await u.select('rating-item', 'P-02')
    await expect(u.field('pilot-rating')).toHaveValue('')
    await u.select('rating-item', 'W-17')
    await expect(u.field('pilot-rating')).toHaveValue('4')
    await view('guest', 'programme')
    await view('player', 'reviews')
    await expect(u.field('pilot-rating')).toHaveValue('')
  },
)

criterion(
  'S5-14',
  'preserve a prior rating on cancellation and block new writes only on that run',
  async (u, view) => {
    for (const rated of [false, true]) {
      if (rated) await fresh(u)
      await view('write', 'release')
      await u.click('repeat')
      await u.click('publish-all')
      await view('player', 'item/W-17')
      const url = u.page.url()
      if (rated) {
        await u.open('reviews')
        await u.select('pilot-rating', '4')
        await u.click('save-rating')
        await u.contains('4 / 5')
      }
      await view('write', 'release')
      await u.click('cancel-item')
      await u.click('confirm-cancel')
      await view('player', 'reviews')
      await u.absent('save-rating')
      if (rated) await u.contains('4 / 5')
      else await u.excludes('Saved rating')
      await u.open('item/W-17')
      await u.contains('Cancelled', 'item-detail')
      expect(u.page.url()).toBe(url)
      await u.open('item/W-18')
      await u.excludes('Cancelled', 'item-detail')
    }
  },
)

criterion(
  'F5-04',
  'share an edited score with a later speaker without sharing the comment',
  async (u, view) => {
    await linkAfterRating(u, view)
    await u.click('share-score')
    await u.click('confirm-score')
    await view('manual', 'reviews')
    await u.contains('5 / 5')
    await u.excludes('For speakers')
  },
)

criterion(
  'F9-04',
  'keep score and text grants separate through comment suspension and restoration',
  async (u, view) => {
    await linkAfterRating(u, view)
    await u.click('share-comment')
    await u.click('confirm-comment')
    await view('manual', 'reviews')
    await u.contains('For speakers')
    await u.excludes('5 / 5')
    await view('write', 'reviews')
    await u.click('speaker-feedback')
    await view('manual', 'reviews')
    await u.excludes('For speakers')
    await view('write', 'reviews')
    await u.click('speaker-feedback')
    await view('manual', 'reviews')
    await u.contains('For speakers')
  },
)

criterion(
  'F11-04',
  'expire saved and draft ratings while retaining the outcome, rule and admission',
  async (u, view) => {
    await view('write', 'reviews')
    await u.select('proof-actor', 'player')
    await u.click('check-walkin')
    await u.select('item-policy', 'present')
    await u.fill('rating-time', '2027-06-19T14:05')
    await u.click('set-rating-time')
    await u.select('outcome', 'interrupted')
    await u.click('record-outcome')
    await u.fill('rating-time', '2027-06-19T15:00')
    await u.click('set-rating-time')
    await view('player', 'reviews')
    await u.select('pilot-rating', '4')
    await u.click('save-rating')
    await u.select('pilot-rating', '3')
    await u.visible('rating-dirty')
    await view('head', 'settings')
    await u.select('retention', 'reviews')
    await u.fill('retention-owner', 'org')
    await u.fill('retention-date', '2027-07-01')
    await u.click('set-retention')
    await u.fill('review-date', '2027-07-01')
    await u.click('run-calendar')
    await u.click('retention-approved')
    await u.click('expire-data')
    await u.visible('expired-reviews')
    await view('player', 'reviews')
    await u.excludes('4 / 5')
    await u.absent('rating-dirty')
    await expect(u.field('pilot-rating')).toHaveValue('')
    await u.contains('Interrupted')
    await u.visible('save-rating')
    await view('write', 'reviews')
    await expect(u.field('item-policy')).toHaveValue('present')
    await u.select('proof-actor', 'player')
    await u.disabled('check-walkin')
  },
)
