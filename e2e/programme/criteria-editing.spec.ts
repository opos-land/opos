import { expect } from '@playwright/test'
import { criterion } from './criteria'
criterion(
  'P1-07',
  'revert one draft field and confirm discarding or removing a private repeat',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'release')
    await u.fill('title', 'New')
    await u.click('x-save')
    await u.click('x-revert')
    await u.contains('Cartography', 'pending')
    await u.contains('16:00', 'pending')
    await u.click('x-discard')
    await u.click('x-back')
    await u.contains('16:00', 'pending')
    await u.click('x-discard')
    await u.click('x-confirm')
    await u.absent('pending')
    await u.click('x-repeat')
    await u.click('x-remove')
    await u.click('x-back')
    await u.contains('W-18', 'repeat')
    await u.click('x-remove')
    await u.click('x-confirm')
    await u.absent('repeat')
    await u.disabled('delete-live')
    expect(
      await u
        .field('go-operations')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--symbol')),
    ).toContain('url(')
  },
)
criterion('P3-03', 'release the room without releasing a draft time or title', async (u, view) => {
  await view('write', 'operations')
  await u.select('op-area', 'release')
  await u.fill('title', 'Private')
  await u.click('x-save')
  await u.click('x-room')
  await u.contains('Cartography C 14:00', 'public')
  await u.contains('Private', 'pending')
  await u.contains('16:00', 'pending')
  await u.as('guest')
  await u.contains('Cartography C 14:00', 'public')
  await u.absent('pending')
})
criterion('P3-07', 'block an invalid interval but release an unrelated move', async (u, view) => {
  await view('write', 'operations')
  await u.select('op-area', 'release')
  await u.fill('start', '23:00')
  await u.fill('end', '23:00')
  await u.click('x-interval')
  await u.disabled('x-all')
  await u.click('x-save')
  await u.click('x-room')
  await u.contains('Cartography C 14:00', 'public')
  await u.fill('end', '01:00')
  await u.click('x-interval')
  await u.disabled('x-all')
  await u.click('overnight')
  await u.click('x-interval')
  await u.click('x-all')
  await u.contains('23:00–01:00', 'public')
})
criterion(
  'P3-18',
  'follow a filtered blocker by keyboard and return to the comparison',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'release')
    await u.fill('end', '09:00')
    await u.click('x-interval')
    await u.select('filter', 'blocked')
    await u.contains('P-02', 'comparison')
    await u.excludes('W-17', 'comparison')
    await u.field('x-fix').press('Enter')
    await expect(u.field('end')).toBeFocused()
    await u.fill('end', '12:00')
    await u.field('x-interval').press('Enter')
    await expect(u.field('x-all')).toBeFocused()
    await u.field('x-all').press('Enter')
    await u.contains('Published', 'op-note')
    await u.as('guest')
    await u.contains('10:00–12:00', 'public')
  },
)
criterion(
  'P6-01',
  'start an empty edition and distinguish a first release from changes',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'release')
    await u.click('x-empty')
    await u.contains('0 changes', 'history')
    await u.excludes('W-17', 'public')
    await u.click('x-first')
    await u.contains('W-17', 'public')
    await u.fill('end', '09:00')
    await u.click('x-interval')
    await u.disabled('x-all')
    await u.contains('0 changes · 0 notices · 0 signs', 'history')
    expect(JSON.parse(await u.download('x-history'))).toEqual({
      changes: [],
      notices: [],
      signs: [],
    })
  },
)
criterion(
  'P6-13',
  'replace both door instructions and reject a stale acknowledgement',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'release')
    await u.click('x-save')
    await u.click('x-room')
    await u.select('destination', 'B')
    await u.click('x-save')
    await u.click('x-room')
    await u.as('door')
    await u.click('x-old')
    await u.contains('Outdated', 'op-note')
    await u.contains('Room B', 'sign-A')
    await u.contains('Room B', 'sign-C')
    await u.contains('East stairs', 'sign-A')
    await u.contains('East stairs', 'sign-C')
    await u.click('x-sign')
    await u.contains('Confirmed', 'sign-A')
    await u.contains('Confirmed', 'sign-C')
  },
)
criterion(
  'F2-05',
  'publish a peer title separately while a move remains blocked',
  async (u, view) => {
    await view('head', 'operations')
    await u.select('op-area', 'release')
    const original = await u.field('link-W-17').getAttribute('href')
    await u.click('peer')
    await u.as('peer')
    await u.fill('title', 'Draft')
    await u.select('destination', 'blocked')
    await u.click('x-save')
    await u.disabled('x-all')
    await u.click('x-title')
    await u.contains('blocked', 'pending')
    await u.as('guest')
    await u.contains('Draft A 14:00', 'public')
    await expect(u.field('link-W-17')).toHaveAttribute('href', /^(#|https:)/)
    await u.click('link-W-17')
    await expect(u.page).toHaveURL((url) => url.hash === original)
    await u.contains('Draft A 14:00', 'published-detail')
  },
)
