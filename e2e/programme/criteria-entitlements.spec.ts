import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'B1-04',
  'separate ticket states and merchandise from test pool eligibility',
  async (u, view) => {
    for (const [e, label] of [
      ['day', 'Wrong day'],
      ['pending', 'Pending payment'],
      ['manual', 'Verify manual sale'],
      ['age', 'Age verification required'],
      ['free', 'Valid'],
    ] as const) {
      await view('tickets', 'access')
      await u.select('shop-ticket', 'T-A')
      await u.select('event', e)
      await u.click('apply-event')
      await view('write', 'access')
      await expect(
        u.page.locator('tr').filter({ hasText: /A01/ }).filter({ hasText: 'T-A' }).last(),
      ).toContainText(label)
    }
    await view('buyer', 'access')
    await u.total('registrations', 2)
    await u.select('orderKind', 'goods')
    await u.click('buy')
    await u.total('registrations', 2)
    await view('help', 'access')
    await u.select('desk-ticket', 'T-F')
    await u.click('verify')
    await u.open('seats')
    await u.click('test-book')
    await u.total('test-count', 1)
    await view('write', 'seats')
    await u.click('end-tests')
    await view('help', 'access')
    await u.select('desk-ticket', 'T-F')
    if (await u.enabled('verify')) await u.click('verify')
    await u.open('seats')
    await u.absent('test-book')
    await u.contains('Test mode ended')
  },
)

criterion(
  'B1-06',
  'recover by ticket after account deletion only until the original cutoff',
  async (u, view) => {
    await view('attendee', 'access')
    await u.click('delete-account')
    await view('help', 'access')
    await u.fill('code-input', 'W01')
    await u.click('lookup')
    await u.click('verify')
    await u.click('recover-place')
    await view('attendee', 'programme')
    await u.contains('W-17', 'recovered-place')
    await view('head', 'settings')
    await u.click('grant-w')
    await view('door', 'door')
    await u.click('expire-w')
    await view('help', 'access')
    await u.fill('code-input', 'W01')
    await u.click('lookup')
    await u.click('verify')
    await u.absent('recover-place')
    await view('attendee', 'programme')
    await u.absent('recovered-place')
  },
)

criterion(
  'B4-04',
  'transfer only the unspent balance and deny the former holder a refund',
  async (u, view) => {
    await view('buyer', 'access')
    await u.click('spend')
    await u.total('balance', 1)
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-A')
    await u.select('event', 'transfer')
    await u.click('apply-event')
    await view('buyer', 'access')
    await u.absent('withdraw-token')
    await view('help', 'access')
    await u.select('desk-ticket', 'T-NEW')
    await u.click('verify')
    await u.total('remainingTokens', 1)
  },
)

criterion(
  'B7-03',
  'resolve a pending payment at the door without reordering the queue',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('second')
    for (const a of ['buyer', 'player'] as const) {
      await view(a, 'seats')
      await u.click('book')
      await u.contains('Waiting')
    }
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-A')
    await u.select('event', 'pending')
    await u.click('apply-event')
    await view('write', 'seats')
    await u.click('handover')
    await view('door', 'door')
    await u.click('ack')
    await u.disabled('admit')
    await u.contains('1 · T-A')
    await u.contains('2 · T-D')
    await u.click('dispute')
    await view('tickets', 'access')
    await u.contains('Awaiting ticket verification')
    await u.select('shop-ticket', 'T-A')
    await u.select('event', 'valid')
    await u.click('apply-event')
    await view('door', 'door')
    await u.contains('1 · T-A')
    await u.contains('2 · T-D')
    await expect(u.field('admit')).toBeEnabled()
    await u.click('admit')
    await u.contains('1 · T-D')
  },
)

criterion(
  'D2-05',
  'reconstruct the four single-game awards from frozen priority and order',
  async (u, view) => {
    await view('head', 'allocation')
    await u.select('drawMode', 'single')
    await u.click('freeze')
    await u.click('award')
    await u.click('replay')
    await u.contains('Identical result')
    const r = JSON.parse(await u.download('save-round')) as {
      run: {
        order: string[]
        choices: Record<string, string[]>
        prior: Record<string, number>
        mode: string
      }
      result: { awards: Record<string, string[]> }
    }
    const order = r.run.order.filter((id) => r.run.choices[id]?.includes('RPG-201'))
    expect(order.length).toBeGreaterThan(4)
    order.sort((a, b) => (r.run.prior[b] || 0) - (r.run.prior[a] || 0))
    expect(order.slice(0, 4).sort()).toEqual(
      Object.keys(r.result.awards)
        .filter((k) => r.result.awards[k]?.length)
        .sort(),
    )
    expect(r.run.mode).toBe('single')
    expect(
      Object.values(r.result.awards)
        .flat()
        .every((i) => i === 'RPG-201'),
    ).toBeTruthy()
  },
)

criterion(
  'D3-04',
  'restrict an awarded ticket once and replay the original allocation',
  async (u, view) => {
    await view('head', 'allocation')
    await u.click('freeze')
    await u.click('award')
    await view('player', 'allocation')
    await expect(u.page.locator('button[id^="return-RPG-"]:enabled').first()).toBeVisible()
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-D')
    await u.select('ticket-days', 'Sun')
    await u.click('validity')
    await view('player', 'allocation')
    await u.visible('lost-RPG-202')
    await expect(u.page.locator('button[id^="return-RPG-"]:enabled')).toHaveCount(0)
    await view('rival', 'allocation')
    await expect(u.page.locator('button[id^="return-RPG-"]:enabled').first()).toBeVisible()
    await view('head', 'allocation')
    await u.click('replay')
    await u.contains('Identical result')
    await fresh(u)
    await view('head', 'allocation')
    await u.click('two-day-list')
    await u.click('freeze')
    await u.click('award')
    const original = JSON.parse(await u.download('save-round')) as { result: unknown }
    await view('player', 'allocation')
    await u.contains('RPG-202', 'active-games')
    await u.contains('RPG-206', 'active-games')
    await u.total('remaining', 0)
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-D')
    await u.select('ticket-days', 'Sun')
    await u.click('validity')
    await view('player', 'allocation')
    await u.visible('lost-RPG-202')
    await u.excludes('RPG-202', 'active-games')
    await u.contains('RPG-206', 'active-games')
    await u.total('remaining', 1)
    await u.disabled('return-RPG-202')
    await view('head', 'allocation')
    await u.click('replay')
    await u.contains('Identical result')
    expect((JSON.parse(await u.download('save-round')) as { result: unknown }).result).toEqual(
      original.result,
    )
  },
)
