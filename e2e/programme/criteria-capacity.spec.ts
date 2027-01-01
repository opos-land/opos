import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'B6-02',
  'protect confirmed seats in both orders of a room change and capacity reduction',
  async (u, view) => {
    await view('write', 'settings')
    await u.select('roomEdit', 'C')
    await u.fill('room-capacity', '12')
    await u.click('save-location')
    await u.open('release')
    await u.visible('drop-location-C')
    await u.move('C')
    await u.disabled('publish-all')
    await u.click('urgent')
    await u.disabled('publish-all')
    await u.click('drop-location-C')
    await u.open('settings')
    await u.select('roomEdit', 'C')
    await u.fill('room-capacity', '12')
    await u.click('save-location')
    await u.contains('Capacity cannot be lower than active commitments.')
    await fresh(u)
    await view('write', 'settings')
    await u.select('roomEdit', 'C')
    await u.fill('room-capacity', '12')
    await u.click('save-location')
    await u.open('release')
    await u.click('publish-all')
    await u.move('C')
    await u.disabled('urgent')
    await u.disabled('publish-all')
    await u.click('discard')
    await u.total('confirmed', 16)
  },
)

criterion(
  'B6-03',
  'recover only the accepted split and remove recovery on cancellation',
  async (u, view) => {
    await view('write', 'release')
    await u.move('B')
    await u.click('propose-split')
    await view('attendee', 'programme')
    await u.click('agree-split')
    await view('write', 'release')
    await u.click('confirm-split')
    await u.click('publish-all')
    await view('attendee', 'access')
    await u.click('delete-account')
    await view('help', 'access')
    await u.fill('code-input', 'W01')
    await u.click('lookup')
    await u.click('verify')
    await u.contains('W-18', 'recover-place')
    await u.click('recover-place')
    await view('attendee', 'programme')
    await u.contains('W-18', 'recovered-place')
    await u.excludes('W-17', 'recovered-place')
    await view('write', 'release')
    await u.click('cancel-repeat')
    await u.click('end-repeat')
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
  'B6-04',
  'replace a ticket for Monday and retain one calendar entry and notice',
  async (u, view) => {
    await view('write', 'seats')
    await u.click('release-one')
    await view('buyer', 'seats')
    await u.click('book')
    await u.contains('Seat confirmed')
    await u.open('access')
    await u.click('link-second')
    await view('tickets', 'access')
    await u.select('shop-ticket', 'T-A')
    await u.select('ticket-days', 'Sun')
    await u.click('validity')
    await view('write', 'seats')
    await u.click('next-day')
    await u.click('replace-ticket')
    if (u.usesPartnerFeed) {
      await u.open('release')
      await u.click('source-override')
      await u.open('seats')
    }
    await u.click('day-release')
    await u.open('copies')
    await u.click('notify-4')
    await view('buyer', 'programme')
    const cal = await u.download('my-calendar')
    expect(cal.match(/UID:R-12-/g)).toHaveLength(1)
    expect(cal).toContain('20270621T113000')
    await u.open('agenda')
    await u.contains('Seat confirmed')
    await u.contains('Monday')
    await u.contains('R-12', 'notice-4')
  },
)

criterion(
  'B6-06',
  'revoke and restore publication authority between preview and release',
  async (u, view) => {
    await view('write', 'release')
    await u.move('C')
    await u.visible('discard')
    await u.contains('Release preview')
    await view('head', 'settings')
    await u.click('publish-access')
    await view('write', 'release')
    await u.disabled('urgent')
    await u.disabled('publish-all')
    await u.open('copies')
    await u.absent('notify-4')
    await view('head', 'settings')
    await u.click('publish-access')
    await view('write', 'release')
    await u.visible('discard')
    await u.contains('Release preview')
    await u.click('urgent')
    await u.open('copies')
    await u.visible('notify-4')
    await u.absent('notify-5')
  },
)

criterion(
  'F7-02',
  'discard an exception without reusing its decision or changing policy',
  async (u, view) => {
    await view('head', 'settings')
    await u.select('over', 'draw')
    await u.open('release')
    await u.move('B')
    await u.open('settings')
    await u.absent('over')
    await view('write', 'release')
    await u.absent('remedy')
    await view('head', 'release')
    await u.fill('capacity-reason', '')
    await u.click('remedy')
    await u.contains('Enter a reason')
    await u.fill('capacity-reason', 'Safety')
    await u.click('remedy')
    await u.contains('Ready for release')
    await u.click('discard')
    await u.absent('remedy')
    await u.absent('settlement-log')
    await u.move('B')
    await u.disabled('urgent')
    await u.excludes('Ready for release')
  },
)

criterion(
  'F7-03',
  'reconcile the four drawn IDs with guarantees and restored credits',
  async (u, view) => {
    await view('head', 'settings')
    await u.select('over', 'draw')
    await u.open('release')
    await u.move('B')
    const ids = (await u.text()).match(/W\d\d/g)
    expect(ids).toHaveLength(4)
    await u.fill('capacity-reason', 'Safety')
    await u.click('remedy')
    await u.click('publish-all')
    await u.total('confirmed', 12)
    await u.total('waiting', 4)
    await u.total('refunds', 4)
    const decision: unknown = JSON.parse(await u.download('settlement-log'))
    expect(decision).toMatchObject({ affected: ids, n: 4 })
  },
)
