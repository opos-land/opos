import { expect } from '@playwright/test'
import { criterion, type View } from './criteria'
import type { Pilot } from './pilot'

async function offerRole(u: Pilot, view: View) {
  await view('candidate', 'people')
  await u.select('format', 'panel')
  await u.fill('why', 'Expert')
  await u.click('submit-proposal')
  await view('write', 'people')
  await u.fill('assessment', 'Secret')
  await u.click('record-assessment')
  await u.click('offer')
}

criterion(
  'S1-10',
  'separate a cast release from an urgent move and exclude private contacts',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('Nova', 'hidden@example.test')
    await u.open('release')
    await u.move()
    await u.click('urgent')
    await view('guest', 'programme')
    await u.excludes('Nova')
    await u.contains('Atlas')
    await view('write', 'release')
    await u.click('publish-all')
    await view('guest', 'programme')
    await u.contains('Nova')
    await u.excludes('hidden@example.test')
    await u.open('copies')
    const table = await u.download('export-table')
    expect(table).toContain('Nova')
    expect(table).not.toContain('hidden@example.test')
    const copy = await u.download('export-public')
    expect(copy).toContain('Nova')
    expect(copy).not.toContain('hidden@example.test')
  },
)

criterion(
  'S1-14',
  'keep telephone and group readiness separate from accepting an invitation',
  async (u, view) => {
    await offerRole(u, view)
    await u.click('phone')
    await u.click('ready')
    await u.contains('Cast ready')
    await view('candidate', 'people')
    await u.visible('accept-role')
    await u.excludes('Secret')
    await u.click('accept-role')
    await u.visible('confirm-coConfirmed')
    await u.excludes('Secret')
  },
)

criterion(
  'S3-15',
  'retain separate time replies after recording a phone response and group readiness',
  async (u, view) => {
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('self', 'people')
    await u.click('confirm-confirmed')
    await offerRole(u, view)
    await view('candidate', 'people')
    await u.click('accept-role')
    await view('write', 'people')
    await u.click('phone')
    await u.click('ready')
    await u.contains('Cast ready')
    await view('candidate', 'people')
    await u.visible('confirm-coConfirmed')
    await view('self', 'people')
    await u.contains('Time confirmed')
  },
)

criterion(
  'S3-19',
  'publish the accepted credit separately and require confirmation for the new time',
  async (u, view) => {
    await offerRole(u, view)
    await view('candidate', 'people')
    await u.click('accept-role')
    await u.click('confirm-coConfirmed')
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('guest', 'programme')
    await u.excludes('Comet')
    await view('write', 'release')
    await u.contains('Comet')
    await u.click('publish-all')
    await view('guest', 'programme')
    await u.contains('Comet')
    await u.open('copies')
    const table = await u.download('export-table')
    expect(table).toContain('Comet')
    expect(table).not.toContain('Secret')
    await view('candidate', 'people')
    await u.contains('14:30')
    await u.visible('confirm-coConfirmed')
    await u.excludes('Secret')
    await u.excludes('Time confirmed')
  },
)

criterion(
  'S3-21',
  'refer a single accepted contribution without issuing a code or adjusting an order',
  async (u, view) => {
    await offerRole(u, view)
    await u.absent('record-credit')
    await view('candidate', 'people')
    await u.click('accept-role')
    await view('write', 'people')
    await u.click('record-credit')
    await u.disabled('record-credit')
    await view('tickets', 'access')
    await u.visible('record-code')
    await u.visible('paid-review')
    await u.absent('redeem')
    await u.excludes('DEMO-01')
    await u.contains('Comet')
    expect((await u.text()).match(/Comet/g)).toHaveLength(1)
    await u.excludes('W-17')
  },
)
