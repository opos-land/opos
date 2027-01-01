import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'B2-02',
  'show the verified attendee and independent limits before booking',
  async (u, view) => {
    await view('help', 'access')
    await u.select('desk-ticket', 'T-B')
    await u.click('verify')
    await u.click('guardian')
    await view('buyer', 'access')
    await u.click('spend')
    await u.open('seats')
    for (const [ticket, name, n] of [
      ['T-A', 'Robin', 1],
      ['T-B', 'Alex', 2],
      ['T-A', 'Robin', 1],
    ] as const) {
      await u.select('ticket', ticket)
      await u.contains(name, 'selected-attendee')
      await u.contains(ticket, 'selected-attendee')
      await u.total('selected-tokens', n)
    }
  },
)

criterion(
  'B4-01',
  'count both pools together until an existing booking ends exactly',
  async (u, view) => {
    await view('player', 'operations')
    await u.select('op-area', 'limits')
    await u.total('active-places', 1)
    await u.disabled('x-book-second')
    await u.click('x-open-pool')
    await u.click('x-book-second')
    await u.total('active-places', 2)
    await u.disabled('x-book-third')
    await u.select('poolClock', '14:59')
    await u.disabled('x-book-third')
    await u.select('poolClock', '15:00')
    await u.total('active-places', 1)
    await u.click('x-book-third')
    await u.total('active-places', 2)
    await u.contains('Third · Confirmed')
  },
)

criterion(
  'B10-05',
  'inherit and override approval without rewriting live or disabled editions',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'methods')
    await u.click('x-enable')
    await u.select('formatDefault', 'approval')
    await u.click('x-set-default')
    await u.contains('approval', 'method-W-17')
    await u.select('overrideMethod', 'queue')
    await u.click('x-override')
    await u.click('x-open-method')
    await u.select('formatDefault', 'direct')
    await u.click('x-set-default')
    await u.contains('approval', 'method-W-17')
    await u.contains('queue', 'method-W-18')
    await u.contains('direct', 'method-W-19')
    await u.select('methodEdition', 'E2')
    await u.select('formatDefault', 'approval')
    await u.disabled('x-set-default')
    await u.contains('direct', 'method-W-17')
    await u.select('methodEdition', 'E1')
    await u.contains('approval', 'method-W-17')
  },
)

criterion(
  'D1-03',
  'explain a speaking conflict while preserving the other ranked choice',
  async (u, view) => {
    await view('write', 'allocation')
    await u.click('busy-L01')
    await u.click('freeze')
    await u.click('award')
    await view('player', 'allocation')
    await u.contains('Speaking · Sat 10:15–11:15', 'excluded-RPG-202')
    await u.excludes('RPG-203', 'excluded-RPG-202')
    await u.contains('RPG-203', 'eligible-games')
  },
)

criterion(
  'F6-07',
  'share one child wallet across verified guardians while isolating the sibling',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('allow-remote')
    await view('buyer', 'access')
    await u.select('orderKind', 'child')
    await u.click('buy')
    await u.click('online-guardian')
    await u.select('guardian-child', 'T-G')
    await u.click('online-guardian')
    await view('rival', 'access')
    await u.click('online-guardian')
    await view('help', 'access')
    for (const n of [1, 2, 3]) await u.click('approve-guardian-' + n)
    await view('write', 'seats')
    await u.click('release-one')
    await view('buyer', 'seats')
    await u.select('ticket', 'T-B')
    await u.click('use-selected-token')
    await u.total('selected-tokens', 1)
    await u.select('ticket', 'T-G')
    await u.total('selected-tokens', 2)
    await view('rival', 'seats')
    await u.select('ticket', 'T-B')
    await u.total('selected-tokens', 1)
    await u.disabled('use-selected-token')
    await u.absent('child-slot')
    await u.contains('11:30', 'child-reservations')
    await u.click('withdraw')
    await u.total('selected-tokens', 2)
    await u.click('use-selected-token')
    await u.total('selected-tokens', 1)
    await expect(u.field('ticket').locator('option[value="T-G"]')).toHaveCount(0)
    await view('write', 'seats')
    await u.click('release-one')
    await view('buyer', 'seats')
    await u.select('ticket', 'T-G')
    await u.total('selected-tokens', 2)
    await u.click('use-selected-token')
    await u.total('selected-tokens', 1)
    await view('head', 'settings')
    for (const line of ['buyer · T-B', 'rival · T-B', 'buyer · T-G'])
      await u.contains(line, 'guardian-spending')
  },
)
