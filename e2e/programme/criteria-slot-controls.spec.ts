import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'S4-06',
  'apply one room lock to moves in both directions across all scheduling tools',
  async (u, view) => {
    await view('peer', 'operations')
    await u.select('op-area', 'locks')
    await u.click('x-lock-room')
    await u.as('write')
    await u.fill('privateTitle', 'Saved separately')
    await u.click('x-save-title')
    for (const via of ['form', 'grid', 'import', 'urgent']) {
      await u.select('moveVia', via)
      for (const id of ['W-17', 'P-02']) {
        await u.select('moving', id)
        const destination = id === 'W-17' ? 'C' : 'B'
        if (via === 'form') await u.select('formDestination', destination)
        if (via === 'grid') await u.click('x-cell-' + destination)
        if (via === 'import') await u.fill('incomingSlot', id + ' ' + destination)
        if (via === 'urgent') await u.contains(destination, 'urgent-slot')
        await u.click('x-try-move')
        await u.contains('Locked', 'op-note')
        await u.contains('W-17 A · P-02 C', 'working-rooms')
        await u.contains('Saved separately', 'private-title')
      }
    }
    await u.as('peer')
    await u.click('x-unlock')
    await u.as('write')
    await u.click('x-try-move')
    await u.contains('P-02 B', 'working-rooms')
  },
)

criterion(
  'F2-01',
  'reject partial overlap and a stale save without locking Sunday',
  async (u, view) => {
    await view('peer', 'operations')
    await u.select('op-area', 'locks')
    await u.click('x-lock-interval')
    await u.as('write')
    await u.select('lockDay', 'Sat')
    await u.click('x-try-interval')
    await u.contains('Locked', 'op-note')
    await u.select('lockDay', 'Sun')
    await u.click('x-try-interval')
    await u.contains('Sun 11:30', 'interval-log')
    await u.as('peer')
    await u.click('x-expire-lock')
    await u.click('x-stale-save')
    await u.contains('Expired', 'op-note')
    await u.excludes('Sat', 'interval-log')
  },
)

criterion(
  'S4-17',
  'publish only the urgent slot and protect a publicly occupied destination',
  async (u, view) => {
    await view('write', 'release')
    await u.fill('item-name', 'Hidden cartography')
    await u.click('save-name')
    await u.open('people')
    await u.addSpeaker('Unreleased host', '')
    await u.open('release')
    await u.move()
    await u.click('probe-public')
    await u.contains('Occupied by W-17', 'destination-check')
    await u.disabled('stage-destination')
    await u.click('urgent')
    await u.click('probe-public')
    await u.contains('Available', 'destination-check')
    await expect(u.field('stage-destination')).toBeEnabled()
    await view('guest', 'copies')
    const data = await u.download('export-table')
    expect(data).toContain('ON-01')
    expect(data).toContain('14:30')
    expect(data).not.toMatch(/Hidden cartography|Unreleased host|Internal draft/)
    await u.open('item/P-02')
    await u.contains('Lore', 'item-detail')
    await u.excludes('12:04', 'item-detail')
  },
)

criterion(
  'S4-22',
  'recalculate live grid occupancy by day at the exact end and on cancellation',
  async (u, view) => {
    await view('guest', 'timetable')
    await u.select('grid-clock', '14:15')
    await u.contains('W-17 · 15:00', 'grid-active')
    await u.select('grid-day', 'Sun')
    await u.excludes('W-17', 'grid-active')
    await u.select('grid-day', 'Sat')
    await u.contains('W-17', 'grid-active')
    await u.select('grid-clock', '15:00')
    await u.excludes('W-17', 'grid-active')
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('guest', 'timetable')
    await u.select('grid-clock', '14:15')
    await u.excludes('W-17', 'grid-active')
    await u.click('grid-cancelled')
    await u.contains('Cancelled', 'item-detail')
  },
)

criterion(
  'F7-01',
  'keep every guarantee and waiting position after refusing a smaller room',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'protection')
    const rows = u.field('place-register').locator('tbody tr')
    const before = await rows.allTextContents()
    expect(before.filter((x) => x.includes('Guaranteed'))).toHaveLength(16)
    expect(before.filter((x) => x.includes('Waiting'))).toHaveLength(4)
    expect(new Set(before).size).toBe(20)
    await u.select('capacityTarget', '12')
    await u.click('x-change-room')
    await u.contains('4 places short', 'op-note')
    expect(await rows.allTextContents()).toEqual(before)
    await u.as('attendee')
    await u.contains('Guaranteed', 'my-guarantee')
    await u.absent('place-register')
  },
)
