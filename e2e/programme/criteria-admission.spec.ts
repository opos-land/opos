import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'B2-03',
  'recover W01 by badge and revoke the previous match on input',
  async (u, view) => {
    await view('attendee', 'access')
    await u.click('delete-account')
    await view('help', 'access')
    await u.fill('code-input', 'W01')
    await u.click('lookup')
    await u.click('verify')
    await u.visible('recover-place')
    await u.fill('code-input', 'T-B')
    await u.absent('recover-place')
    await u.disabled('verify')
    await u.fill('code-input', 'W01')
    await u.click('lookup')
    await u.click('verify')
    await u.click('recover-place')
    await view('attendee', 'programme')
    await u.contains('W-17', 'recovered-place')
    await u.contains('Seat confirmed', 'recovered-place')
  },
)
criterion(
  'B3-01',
  'protect the last seat across two windows and a repeated request',
  async (u, view, popup) => {
    await view('write', 'seats')
    await u.click('release-one')
    const a = await popup('client-player'),
      b = await popup('client-rival')
    await a.locator('#join').click()
    await expect(a.locator('output')).toContainText('Seat confirmed')
    await expect(b.locator('#join')).toBeDisabled()
    await a.locator('#join').click()
    await u.total('count', 5)
    await u.total('queue', 0)
  },
)
criterion('B4-03', 'preserve both token balances after a child takes control', async (u, view) => {
  await view('help', 'access')
  await u.select('desk-ticket', 'T-B')
  await u.click('verify')
  await u.click('guardian')
  await view('buyer', 'access')
  await u.total('balance', 2)
  await u.total('child-balance', 2)
  await u.click('spend-child')
  await u.total('child-balance', 1)
  await u.total('balance', 2)
  await u.click('handoff')
  await u.absent('spend-child')
  await u.total('balance', 2)
  await view('child', 'access')
  await u.total('child-balance', 1)
  await u.disabled('spend-child')
})
criterion(
  'B4-05',
  'preserve the active limit while waiting and consume a single right once',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('second')
    await view('buyer', 'access')
    await u.total('rolling', 2)
    await u.open('seats')
    await u.click('book')
    await u.contains('Waiting')
    await u.open('access')
    await u.total('rolling', 2)
    await u.click('single-use')
    await u.disabled('single-use')
    await u.open('seats')
    await u.open('access')
    await u.disabled('single-use')
    await u.total('rolling', 2)
  },
)
criterion(
  'B5-03',
  'withdraw a promoted place and check the next attendee’s plan and notice',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('second')
    for (const actor of ['rival', 'buyer'] as const) {
      await view(actor, 'seats')
      await u.click('book')
      await u.contains('Waiting')
    }
    await view('write', 'seats')
    await u.total('queue', 2)
    await u.click('release-one')
    await view('rival', 'seats')
    await u.contains('Seat confirmed')
    await u.click('withdraw')
    await u.open('agenda')
    await u.absent('agenda-R-12')
    await view('buyer', 'seats')
    await u.contains('Seat confirmed')
    await u.open('programme')
    await u.contains('Promoted')
    await u.open('agenda')
    await u.visible('agenda-R-12')
  },
)
criterion(
  'B7-06',
  'reconcile a numbered paper list once without reopening online entry',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('second')
    await u.click('handover')
    await view('door', 'door')
    await u.click('ack')
    const sheet = await u.download('paper-list')
    expect(sheet).toContain('R-12 / 1')
    expect(sheet).toContain('R01')
    await u.click('offline')
    await u.click('check-R01')
    await u.total('paperCount', 1)
    await u.disabled('reconcile')
    await u.click('offline')
    await u.click('reconcile')
    await u.total('paperCount', 0)
    await u.disabled('reconcile')
    const log: unknown = JSON.parse(await u.download('paper-audit'))
    expect(log).toEqual([
      expect.objectContaining({
        list: 'R-12 / 1',
        action: 'check R01',
        manual: true,
        pending: false,
      }),
    ])
    await view('write', 'seats')
    await u.absent('release-one')
  },
)
criterion(
  'B10-08',
  'require explicit approval after a confirmed place is released',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('enable-approval')
    await u.select('itemMethod', 'approval')
    await u.select('p-limit', 1)
    await u.fill('criteria', 'First workshop')
    await u.click('defaults')
    await u.open('release')
    await u.click('publish-all')
    for (const actor of ['player', 'rival'] as const) {
      await view(actor, 'item/P-02')
      await u.click('p-apply')
    }
    await view('write', 'item/P-02')
    await u.click('p-approve-2')
    await u.disabled('p-approve-1')
    await view('rival', 'item/P-02')
    await u.total('approval-debit', 1)
    await u.click('p-release')
    await u.total('approval-debit', 0)
    await view('player', 'item/P-02')
    await u.total('approval-debit', 0)
    await u.visible('p-withdraw')
    await u.open('agenda')
    await u.absent('agenda-P-02')
    await view('write', 'item/P-02')
    await u.click('p-approve-1')
    await view('player', 'agenda')
    await u.contains('P-02', 'confirmed-talks')
    await expect(u.field('agenda-P-02')).toHaveCount(1)
    await view('rival', 'agenda')
    await u.absent('agenda-P-02')
    await view('player', 'item/P-02')
    await u.total('approval-debit', 1)
    await view('rival', 'item/P-02')
    await u.total('approval-debit', 0)
  },
)
criterion(
  'F6-10',
  'reject mismatches and recover through the desk after source revocation',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('allow-source')
    await view('buyer', 'access')
    await u.click('trusted-check')
    await u.disabled('handoff')
    await u.click('trusted-match')
    await u.click('trusted-check')
    await expect(u.field('handoff')).toBeEnabled()
    await view('head', 'settings')
    await u.click('withdraw-source-1')
    await u.click('allow-source')
    await view('buyer', 'access')
    await u.disabled('handoff')
    await u.absent('trusted-check')
    await view('help', 'access')
    await u.select('desk-ticket', 'T-B')
    await u.click('verify')
    await u.click('guardian')
    await view('buyer', 'access')
    await expect(u.field('handoff')).toBeEnabled()
  },
)
