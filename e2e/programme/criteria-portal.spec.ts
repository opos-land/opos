import { test } from '@playwright/test'
import { expect } from '@playwright/test'
import { criterion } from './criteria'
test.use({ timezoneId: 'America/Los_Angeles' })
criterion(
  'P4-06',
  'render Warsaw dates at the repeated hour independently of browser time',
  async (u, view) => {
    await view('guest', 'operations')
    await u.select('op-area', 'plan')
    expect(await u.page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(
      'America/Los_Angeles',
    )
    await u.contains('02:30 GMT+2', 'timeline')
    await u.contains('02:30 GMT+1', 'timeline')
    await u.contains('23:30', 'timeline')
    await u.contains('31 Oct', 'timeline')
    await u.contains('Online', 'timeline')
    await u.contains('Polski', 'timeline')
  },
)
criterion(
  'P4-08',
  'restore filters after a move and focus the original result',
  async (u, view) => {
    await view('attendee', 'operations')
    await u.select('op-area', 'plan')
    await u.select('place', 'A')
    await u.select('topic', 'maps')
    await u.click('x-open-W-19')
    await u.click('x-move')
    await u.click('x-return')
    await u.contains('outside', 'op-note')
    await expect(u.field('x-follow')).toBeFocused()
    await expect(u.field('place')).toHaveValue('A')
    await expect(u.field('topic')).toHaveValue('maps')
    await u.click('x-follow')
    await u.contains('W-19', 'detail')
    await u.contains('Room C', 'detail')
  },
)
criterion(
  'P4-10',
  'distinguish queue from partner entry and hide actions after cancellation',
  async (u, view) => {
    await view('guest', 'operations')
    await u.select('op-area', 'plan')
    await u.click('x-open-W-19')
    await u.contains('Queue', 'detail')
    await u.click('x-return')
    await u.click('x-open-L-09')
    await u.contains('Partner', 'detail')
    await u.contains('10:00', 'detail')
    await expect(u.field('provider')).toHaveAttribute(
      'href',
      'https://partner.example.invalid/legends',
    )
    await u.absent('x-book')
    await u.excludes('Average', 'detail')
    await u.excludes('Rate', 'detail')
    await u.click('x-cancel')
    await u.absent('provider')
  },
)
criterion(
  'P4-23',
  'hold refresh time on failure then remove withdrawn fields at the same revision',
  async (u, view) => {
    await view('guest', 'operations')
    await u.select('op-area', 'plan')
    await u.click('x-open-W-19')
    await u.contains('Atlas', 'detail')
    await u.click('x-fail')
    await u.click('x-cancel')
    await u.contains('Retry', 'op-note')
    await u.contains('12:00', 'detail')
    await u.click('x-retry')
    await u.contains('Cancelled', 'detail')
    await u.contains('12:05', 'detail')
    await u.click('x-withdraw')
    await u.excludes('Atlas', 'detail')
    await u.contains('v4', 'detail')
  },
)
criterion(
  'P5-06',
  'compute half-open overlaps across midnight with unique links',
  async (u, view) => {
    await view('attendee', 'operations')
    await u.select('op-area', 'plan')
    await u.contains('Overlap', 'item-W-19')
    await u.contains('Overlap', 'item-W-20')
    await u.excludes('Overlap', 'item-ON')
    await u.contains('Online', 'item-ON')
    await u.contains('23:30', 'item-W-19')
    await u.contains('00:30', 'item-W-19')
    await expect(u.field('x-open-W-19')).toHaveAttribute(
      'href',
      'https://partner.example.invalid/legends',
    )
    await expect(u.field('x-open-W-20')).toHaveAttribute(
      'href',
      'https://partner.example.invalid/legends',
    )
    expect(await u.field('x-open-W-19').getAttribute('href')).not.toBe(
      await u.field('x-open-W-20').getAttribute('href'),
    )
  },
)
criterion(
  'P5-07',
  'order a cross-edition plan by instant and remove only the scoped like',
  async (u, view) => {
    await view('attendee', 'operations')
    await u.select('op-area', 'plan')
    await u.click('combined')
    await u.contains('Overlap', 'item-E2')
    await u.contains('Europe/London', 'item-E3')
    await u.contains('America/New_York', 'item-E2')
    expect(
      await u.page
        .locator('#timeline [data-like]')
        .evaluateAll((nodes) =>
          nodes.map((el) => el.id).filter((k) => ['item-E2', 'item-E3'].includes(k)),
        ),
    ).toEqual(['item-E2', 'item-E3'])
    await u.select('edition', 'E2')
    await u.absent('item-E3')
    await u.click('x-drop-E2')
    await u.select('edition', 'all')
    await u.absent('item-E2')
    await u.contains('Cartography', 'item-E3')
    await u.contains('Cartography', 'item-W-19')
  },
)
criterion(
  'P5-17',
  'refresh a visible schedule and catch up on resume without a reminder',
  async (u, view) => {
    await view('attendee', 'operations')
    await u.select('op-area', 'plan')
    await u.click('x-move')
    await u.contains('Room C', 'item-W-19')
    await u.click('x-fail')
    await u.click('x-move')
    await u.contains('Retry', 'op-note')
    await u.contains('Room C', 'item-W-19')
    await u.click('x-retry')
    await u.contains('Room A', 'item-W-19')
    await u.click('x-hide')
    await u.click('x-move')
    await u.contains('Room A', 'item-W-19')
    await u.click('x-hide')
    await u.contains('Room C', 'item-W-19')
    await u.contains('Reminders off', 'timeline')
  },
)
criterion('F4-03', 'propagate a route segment to affected likes across rooms', async (u, view) => {
  await view('write', 'operations')
  await u.select('op-area', 'plan')
  await u.fill('route', 'Ramp')
  await u.click('x-route')
  await u.as('attendee')
  await u.contains('Ramp', 'item-W-19')
  await u.contains('Ramp', 'item-M-01')
  await u.excludes('Ramp', 'item-W-20')
  await u.contains('Side', 'item-W-20')
})
criterion(
  'S5-11',
  'complete the full workshop early without advancing the rating window',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'plan')
    await u.fill('minutes', '45')
    await u.click('x-finish')
    await u.as('attendee')
    await u.click('x-open-W-19')
    await u.contains('Completed', 'detail')
    await u.disabled('x-rate')
    await u.click('x-end')
    await u.click('x-rate')
    await u.contains('Private 4/5', 'detail')
  },
)
