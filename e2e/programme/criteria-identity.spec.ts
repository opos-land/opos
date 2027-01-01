import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'B1-01',
  'link two day tickets to one attendee and preserve the other balance',
  async (u, view) => {
    await view('help', 'access')
    await u.select('desk-ticket', 'T-A')
    await u.click('verify')
    await u.select('desk-ticket', 'T-B')
    await u.click('verify')
    await u.click('guardian')
    await view('buyer', 'access')
    await u.click('link-second')
    await u.disabled('link-second')
    await u.total('child-balance', 2)
    await u.click('spend')
    await u.total('balance', 1)
    await u.total('child-balance', 2)
    await u.open('seats')
    await u.select('ticket', 'T-A')
    await u.total('identities', 1)
    await u.select('ticket', 'T-A2')
    await u.contains('A01')
    await u.select('ticket', 'T-B')
    await u.contains('A02')
    await u.open('access')
    await u.total('balance', 1)
    await u.total('child-balance', 2)
  },
)

criterion(
  'B1-05',
  'separate name corrections, cancellation and transfer of remaining credit',
  async (u, view) => {
    for (const event of ['rename', 'cancel', 'transfer']) {
      if (event !== 'rename') await fresh(u)
      await view('help', 'access')
      await u.select('desk-ticket', 'T-B')
      await u.click('verify')
      await u.click('guardian')
      await view('buyer', 'access')
      await u.click('spend')
      await u.click('link-second')
      await view('tickets', 'access')
      await u.select('shop-ticket', 'T-A')
      await u.select('event', event)
      await u.click('apply-event')
      await view('buyer', 'access')
      await u.total('child-balance', 2)
      await u.open('seats')
      await u.select('ticket', 'T-A2')
      await u.contains('A01')
      await view('help', 'access')
      await u.select('desk-ticket', 'T-A')
      if (event === 'rename') {
        await u.click('verify')
        await view('buyer', 'access')
        await u.total('balance', 1)
      } else await u.disabled('verify')
      if (event === 'transfer') {
        await u.select('desk-ticket', 'T-NEW')
        await u.click('verify')
        await u.total('remainingTokens', 1)
        await view('tickets', 'access')
        await u.select('shop-ticket', 'T-A')
        await u.disabled('apply-event')
      }
    }
  },
)

criterion(
  'F6-01',
  'switch between two attendees after remote approval and verify independent limits',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('allow-remote')
    await view('buyer', 'access')
    await u.click('online-guardian')
    await view('help', 'access')
    await u.click('approve-guardian-1')
    await view('buyer', 'access')
    await u.total('balance', 2)
    await u.total('child-balance', 2)
    await u.total('rolling', 2)
    await u.total('child-active', 1)
    await u.click('spend-child')
    await u.total('child-balance', 1)
    await u.total('balance', 2)
    await u.open('seats')
    await u.select('ticket', 'T-B')
    await expect(u.field('ticket')).toHaveValue('T-B')
    await u.contains('A02')
    await u.select('ticket', 'T-A')
    await expect(u.field('ticket')).toHaveValue('T-A')
    await u.contains('A01')
    await u.select('ticket', 'T-B')
    await expect(u.field('ticket')).toHaveValue('T-B')
    await u.contains('A02')
    await u.open('access')
    await u.total('child-balance', 1)
    await u.total('balance', 2)
    await u.click('rolling-child')
    await u.total('child-active', 2)
    await u.total('rolling', 2)
  },
)

criterion(
  'F6-06',
  'keep booking details private until approval and inspect the verification history',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('allow-remote')
    await view('buyer', 'access')
    await u.click('online-guardian')
    await u.disabled('handoff')
    await u.absent('spend-child')
    await view('help', 'access')
    await u.click('refuse-guardian-1')
    await view('buyer', 'access')
    await u.disabled('handoff')
    await u.absent('spend-child')
    await u.click('online-guardian')
    await view('help', 'access')
    await u.click('approve-guardian-2')
    await view('head', 'settings')
    await u.contains('remote · active')
    await u.contains('help · active')
    await u.contains('help · refused')
    expect(await u.text()).toMatch(/\d{4}-\d\d-\d\dT\d\d:\d\d:[\d.]+Z · help · active/)
    await view('buyer', 'access')
    await expect(u.field('handoff')).toBeEnabled()
  },
)
