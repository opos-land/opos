import { criterion, type View } from './criteria'
import type { Pilot } from './pilot'

async function handOverQueue(u: Pilot, view: View) {
  await view('write', 'seats')
  await u.click('second')
  await view('buyer', 'seats')
  await u.click('book')
  await view('rival', 'seats')
  await u.click('book')
  await view('player', 'seats')
  await u.click('book')
  await view('write', 'seats')
  await u.click('release-one')
  await u.click('handover')
}
async function publishApproval(u: Pilot, view: View) {
  await view('head', 'settings')
  await u.click('enable-approval')
  await u.select('itemMethod', 'approval')
  await u.select('p-limit', '1')
  await u.fill('criteria', 'First')
  await u.click('defaults')
  await u.open('release')
  await u.click('publish-all')
}

criterion(
  'B5-01',
  'open waiting only in the second pool and promote two people in order',
  async (u, view) => {
    await view('buyer', 'seats')
    await u.absent('book')
    await u.contains('first pool is full')
    await view('write', 'seats')
    await u.click('second')
    await view('buyer', 'seats')
    await u.click('book')
    await view('rival', 'seats')
    await u.click('book')
    await view('write', 'seats')
    await u.total('queue', 2)
    await u.click('release-one')
    await u.total('queue', 1)
    await view('buyer', 'seats')
    await u.contains('Seat confirmed')
    await view('write', 'seats')
    await u.click('release-one')
    await u.total('queue', 0)
    await view('rival', 'seats')
    await u.contains('Seat confirmed')
  },
)

criterion(
  'B5-05',
  'freeze online promotion at handover and keep capacity at the door',
  async (u, view) => {
    await handOverQueue(u, view)
    await u.absent('release-one')
    await u.total('queue', 2)
    await view('door', 'door')
    await u.click('ack')
    await u.total('door', 2)
    await u.click('miss')
    await view('write', 'seats')
    await u.absent('release-one')
  },
)

criterion(
  'B6-05',
  'close waiting without refund and remove free-entry priority at the deadline',
  async (u, view) => {
    await view('write', 'settings')
    await u.click('free-preview')
    await u.total('priority', 1)
    await u.total('pending', 2)
    await u.total('refunded', 0)
    await u.click('free-publish')
    await view('attendee', 'item/LIT-114')
    await u.contains('13:50', 'item-detail')
    await view('rival', 'programme')
    await u.contains('Waiting list closed')
    await view('write', 'settings')
    await u.click('deadline-lit')
    await view('attendee', 'item/LIT-114')
    await u.excludes('Guaranteed until', 'item-detail')
    await u.contains('No sign-up', 'item-detail')
    await view('guest', 'item/LIT-114')
    await u.contains('No sign-up', 'item-detail')
  },
)

criterion(
  'B7-01',
  'hold admissions offline until acknowledgement and reuse the accepted copy',
  async (u, view) => {
    await handOverQueue(u, view)
    await view('door', 'door')
    await u.contains('R-12 / 1')
    await u.click('offline')
    await u.disabled('ack')
    await u.absent('walk')
    await u.absent('admit')
    await u.click('offline')
    await u.click('ack')
    await u.absent('ack')
    await u.visible('check-T-A')
    await u.click('offline')
    await u.click('check-T-A')
    await u.absent('check-T-A')
    await u.total('present', 1)
  },
)

criterion(
  'B7-02',
  'count a promoted attendee and a companion once and stop at room capacity',
  async (u, view) => {
    await handOverQueue(u, view)
    await view('door', 'door')
    await u.click('offline')
    await u.disabled('ack')
    await u.click('offline')
    await u.click('ack')
    await u.absent('ack')
    await u.visible('check-T-A')
    await u.click('check-T-A')
    await u.absent('check-T-A')
    await u.total('present', 1)
    await u.click('offline')
    await u.click('miss')
    await u.click('admit')
    await u.total('present', 2)
    await u.click('support')
    await u.total('present', 3)
    await u.total('door', 0)
    await u.disabled('walk')
    await u.click('deadline')
    for (let n = 4; n <= 12; n++) {
      await u.click('walk')
      await u.total('present', n)
    }
    await u.disabled('walk')
    await u.disabled('support')
  },
)

criterion(
  'B7-04',
  'end unused guarantees and admit only from the physical queue',
  async (u, view) => {
    await handOverQueue(u, view)
    await view('door', 'door')
    await u.click('offline')
    await u.disabled('ack')
    await u.click('offline')
    await u.click('ack')
    await u.absent('ack')
    await u.visible('check-T-A')
    await u.click('check-T-A')
    await u.click('offline')
    await u.click('miss')
    await u.click('admit')
    await u.click('support')
    await u.total('door', 0)
    await u.disabled('walk')
    await u.contains('11:20')
    await u.click('deadline')
    await u.contains('Physical queue only')
    await u.absent('admit')
    await u.click('walk')
    await u.total('present', 4)
  },
)

criterion(
  'B10-01',
  'keep a pending application private without reserving or debiting a place',
  async (u, view) => {
    await publishApproval(u, view)
    await view('buyer', 'access')
    await u.click('end-item')
    await u.total('rolling', 1)
    await u.total('balance', 2)
    await u.open('item/P-02')
    await u.click('p-apply')
    await u.open('access')
    await u.total('rolling', 1)
    await u.total('balance', 2)
    await view('rival', 'item/P-02')
    await u.absent('p-withdraw')
    await u.visible('p-apply')
    await view('buyer', 'agenda')
    await u.excludes('P-02', 'confirmed-talks')
    await view('write', 'item/P-02')
    await u.total('approved-P-02', 0)
    await u.contains('Pending')
  },
)

criterion(
  'B10-04',
  'refuse approval after the last seat without adding a partial booking',
  async (u, view) => {
    await publishApproval(u, view)
    await view('player', 'item/P-02')
    await u.click('p-apply')
    await view('rival', 'item/P-02')
    await u.click('p-apply')
    await view('write', 'item/P-02')
    await u.click('p-approve-2')
    await u.disabled('p-approve-1')
    await view('player', 'item/P-02')
    await u.visible('p-withdraw')
    await u.open('agenda')
    await u.excludes('P-02', 'confirmed-talks')
    await view('rival', 'agenda')
    await u.contains('P-02', 'confirmed-talks')
    await view('write', 'item/P-02')
    await u.total('approved-P-02', 1)
  },
)
