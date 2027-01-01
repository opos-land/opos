import { expect } from '@playwright/test'
import { criterion } from './criteria'
criterion('P3-06', 'warn on overlapping names without coupling touching runs', async (u, view) => {
  await view('write', 'operations')
  await u.select('op-area', 'planning')
  await u.select('identity', 'similar')
  await u.select('room', 'namesake')
  await u.contains('Similar speaker', 'warnings')
  await u.contains('Similar room', 'warnings')
  await u.click('x-publish')
  await u.contains('Published', 'op-note')
  await u.fill('from', '16:00')
  await u.click('x-preview')
  await u.excludes('Similar', 'warnings')
  await u.click('x-publish')
})
criterion(
  'S3-16',
  'reset moved replies while preserving the independent repeat',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.click('x-rename')
    await u.contains('Yes · Yes', 'replies')
    await u.click('x-publish')
    await u.contains('Pending · Pending', 'replies')
    await u.contains('W-18 Yes', 'replies')
    await u.as('self')
    await u.click('x-stale')
    await u.contains('Outdated', 'op-note')
    await u.as('write')
    await u.contains('Follow up', 'replies')
  },
)
criterion(
  'S3-17',
  'coordinate an unavailable speaker and cancel pending offers',
  async (u, view) => {
    await view('self', 'operations')
    await u.select('op-area', 'planning')
    await u.click('x-no')
    await u.contains('Accepted · Unavailable', 'my-slot')
    await u.as('write')
    await u.contains('Follow up', 'replies')
    await u.click('x-cancel')
    await u.as('candidate')
    await u.absent('x-join')
    await u.as('self')
    await u.absent('x-yes')
  },
)
criterion(
  'S3-18',
  'compare availability at reply and release with identity conflicts',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.contains('Available from 18:00', 'warnings')
    await u.click('x-publish')
    await u.as('self')
    await u.contains('Available from 18:00', 'my-slot')
    await u.click('x-yes')
    await u.as('write')
    await u.select('identity', 'same')
    await u.disabled('x-publish')
    await u.fill('from', '16:00')
    await u.click('x-preview')
    await u.click('x-publish')
    await u.select('identity', 'similar')
    await u.fill('from', '15:00')
    await u.click('x-preview')
    await u.contains('Similar speaker', 'warnings')
  },
)
criterion(
  'S4-01',
  'distinguish and rename rooms and refuse an orphan assignment',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.fill('building', '')
    await u.click('x-create')
    await u.contains('Building', 'op-note')
    await u.fill('building', 'West')
    await u.click('x-create')
    await u.contains('West / Hall', 'directory')
    await u.contains('East / Hall', 'grid')
    await u.contains('West / Hall', 'grid')
    await u.fill('roomName', 'Star')
    await u.click('x-rename-room')
    await u.contains('D · West / Star', 'directory')
    await u.contains('West / Star', 'grid')
    await u.select('room', 'orphan')
    await u.click('x-assign')
    await u.contains('Unknown', 'op-note')
  },
)
criterion(
  'S4-03',
  'schedule a new manual item and an accepted talk with location checks',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.click('x-accept')
    await u.contains('SUB-01 unscheduled', 'grid')
    await u.click('x-manual')
    await u.select('target', 'SUB-01')
    await u.select('room', 'unknown')
    await u.click('x-assign')
    await u.contains('SUB-01 15:00', 'grid')
    await u.disabled('x-publish')
    await u.select('room', 'online')
    await u.click('x-assign')
    await u.click('x-publish')
    await u.contains('SUB-01 15:00 Online', 'grid')
    await u.contains('M-01 15:00', 'grid')
  },
)
criterion(
  'S4-10',
  'invalidate a lock on revocation and require a new acquisition',
  async (u, view) => {
    await view('peer', 'operations')
    await u.select('op-area', 'planning')
    await u.click('x-lock')
    await u.as('head')
    await u.click('allow')
    await u.as('peer')
    await u.click('x-renew')
    await u.contains('Expired', 'op-note')
    await u.disabled('x-assign')
    await u.disabled('x-publish')
    await u.as('read')
    await u.absent('x-lock')
    await u.as('head')
    await u.click('allow')
    await u.as('peer')
    await u.click('x-renew')
    await u.contains('Expired', 'op-note')
    await u.click('x-lock')
    await u.click('x-renew')
    await u.contains('Renewed', 'op-note')
  },
)
criterion(
  'S4-12',
  'separate shared occupancy from confirmed speaker conflicts',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.select('room', 'shared')
    await u.disabled('x-publish')
    await u.click('shared')
    await u.click('x-publish')
    await u.select('identity', 'same')
    await u.disabled('x-publish')
    await u.select('room', 'other')
    await u.disabled('x-publish')
    await u.select('identity', 'similar')
    await u.contains('Similar speaker', 'warnings')
    await u.click('x-publish')
  },
)
criterion(
  'S4-14',
  'identify equipment and transfer risks and enforce mandatory buffers',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.click('production')
    await u.contains('Missing projector', 'warnings')
    await u.contains('Unverified mic', 'warnings')
    await u.contains('Transfer', 'warnings')
    await u.contains('Three consecutive', 'warnings')
    await u.contains('Optional setup', 'warnings')
    await u.contains('W-18', 'warnings')
    await u.click('x-publish')
    await u.select('equipment', 'verified')
    await u.excludes('Missing projector', 'warnings')
    await u.excludes('Unverified mic', 'warnings')
    await u.click('mandatory')
    await u.disabled('x-publish')
  },
)
criterion(
  'S4-18',
  'reject stale release comparisons for four separate dependencies',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.click('x-preview')
    await u.select('dependency', 'room')
    await u.click('x-update')
    await u.contains('West', 'dependencies')
    await u.click('x-publish')
    await u.contains('Outdated', 'op-note')
    await u.contains('14:00', 'released')
    await u.click('x-preview')
    await u.select('dependency', 'assignment')
    await u.click('x-update')
    await u.contains('17:30', 'dependencies')
    await u.click('x-publish')
    await u.contains('Outdated', 'op-note')
    await u.click('x-preview')
    await u.select('dependency', 'buffer')
    await u.click('x-update')
    await u.contains('10 min', 'dependencies')
    await u.click('x-publish')
    await u.contains('Outdated', 'op-note')
    await u.click('x-preview')
    await u.select('dependency', 'cast')
    await u.click('x-update')
    await u.contains('Vega', 'dependencies')
    await u.click('x-publish')
    await u.contains('Outdated', 'op-note')
    await u.contains('14:00', 'released')
    await u.contains('P-02 draft', 'grid')
    await u.click('x-preview')
    await u.click('x-publish')
    await u.contains('15:00', 'released')
  },
)
criterion('S4-19', 'reconfirm both speakers only after the actual release', async (u, view) => {
  await view('write', 'operations')
  await u.select('op-area', 'planning')
  await u.click('x-rename')
  await u.click('x-preview')
  await u.select('room', 'shared')
  await u.disabled('x-publish')
  await u.contains('Yes · Yes', 'replies')
  await u.select('room', 'other')
  await u.click('x-publish')
  await u.contains('Pending · Pending', 'replies')
  await u.as('self')
  await u.click('x-yes')
  await u.as('candidate')
  await u.click('x-yes')
  await u.as('write')
  await u.contains('Yes · Yes', 'replies')
  await u.contains('W-18 Yes', 'replies')
})
criterion(
  'S4-24',
  'recover a keyboard slot conflict and preserve day and focus across languages',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'planning')
    await u.select('day', 'Sun')
    await u.select('room', 'shared')
    await u.field('x-assign').press('Enter')
    await u.contains('Conflict', 'op-note')
    await u.field('x-language').press('Enter')
    await expect(u.field('room')).toBeFocused()
    await expect(u.field('day')).toHaveValue('Sun')
    await u.select('room', 'other')
    await u.field('x-language').press('Enter')
    await expect(u.field('room')).toBeFocused()
    await u.field('x-assign').press('Enter')
    await u.contains('Scheduled', 'op-note')
    await expect(u.field('day')).toHaveValue('Sun')
  },
)
