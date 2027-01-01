import { expect } from '@playwright/test'
import { criterion, fresh, type View } from './criteria'
import type { Pilot } from './pilot'

async function submit(u: Pilot, view: View, format = 'panel') {
  await view('candidate', 'people')
  await u.select('format', format)
  await u.fill('why', 'Map workshop')
  await u.click('submit-proposal')
  await u.absent('submit-proposal')
  await view('write', 'people')
}

criterion('S1-05', 'log each reveal of equal names under the correct identity', async (u, view) => {
  await view('write', 'people')
  await u.addSpeaker('Atlas', 'first@example.test')
  await u.addSpeaker('Atlas', 'second@example.test')
  const history = u.field('contact-history')
  for (const n of [1, 2]) {
    await u.click('reveal')
    await u.contains('first@example.test')
    await u.contains('second@example.test')
    await u.click('reveal')
    await u.excludes('first@example.test')
    for (const id of [1, 2])
      await expect(history.getByText('write · A/E1 · W-17/' + id)).toHaveCount(n)
    await expect(history).not.toContainText('@example.test')
  }
  await u.open('operations')
  await u.select('op-area', 'directory')
  for (const n of [1, 2]) {
    await u.click('x-show-2')
    await u.contains('second@example.test', 'speaker-row-2')
    await u.excludes('first@example.test')
    await u.click('x-hide-2')
    await u.excludes('second@example.test')
    await expect(
      u.field('my-access').getByText('TP-09 · Programme editor · W-17/2', { exact: true }),
    ).toHaveCount(n)
  }
  await u.select('contactBlock', 'P')
  await u.excludes('second@example.test')
  await u.as('head')
  await expect(
    u.field('all-access').getByText('TP-09 · Programme editor · W-17/2', { exact: true }),
  ).toHaveCount(2)
  await u.excludes('W-17/1', 'all-access')
})
criterion('S1-06', 'revoke contact access without granting editing or export', async (u, view) => {
  await view('write', 'people')
  await u.addSpeaker('Atlas', 'private@example.test')
  await view('head', 'settings')
  await u.click('contact-access')
  await view('read', 'people')
  await u.click('reveal')
  await u.contains('private@example.test')
  await u.absent('manual-name')
  await u.absent('private-export')
  await view('head', 'settings')
  await u.click('contact-access')
  await view('read', 'people')
  await u.absent('reveal')
  await u.excludes('private@example.test')
  await u.contains('read ·', 'contact-history')
})
criterion(
  'S2-07',
  'validate player bounds and isolate RPG fields from workshops',
  async (u, view) => {
    await view('candidate', 'people')
    await u.select('format', 'rpg')
    await u.fill('why', 'A quest')
    await u.fill('level', 'Advanced only')
    await u.fill('warnings', 'Dark themes')
    for (const [min, max, error] of [
      ['0', '2', 'min'],
      ['1.5', '2', 'min'],
      ['3', '2', 'max'],
      ['2', '2.5', 'max'],
    ] as const) {
      await u.fill('min', min)
      await u.fill('max', max)
      await u.click('submit-proposal')
      await u.visible(error + '-error')
    }
    await u.fill('max', '2')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.contains('Advanced only')
    await u.contains('Dark themes')
    await fresh(u)
    await view('candidate', 'people')
    await u.select('format', 'rpg')
    await u.fill('warnings', 'Hidden RPG warning')
    await u.select('format', 'lab')
    await u.absent('warnings')
    await u.fill('why', 'Paint maps')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.contains('Paint maps')
    await u.excludes('Hidden RPG warning')
  },
)
criterion('S2-08', 'reject invalid workshop setup and keep duration separate', async (u, view) => {
  await view('candidate', 'people')
  await u.select('format', 'lab')
  await u.fill('materials', 'Map paper')
  await u.fill('duration', '75')
  await u.fill('why', 'Maps')
  for (const invalid of ['-2', '1.5']) {
    await u.fill('setup', invalid)
    await u.click('submit-proposal')
    await u.visible('setup-error')
    await expect(u.field('duration')).toHaveValue('75')
  }
  await u.fill('setup', '12')
  await u.click('submit-proposal')
  await view('write', 'people')
  await u.contains('Map paper · 12')
  await u.contains('75 ·')
  await u.absent('record-credit')
  await view('tickets', 'access')
  await u.absent('record-code')
  await u.absent('paid-review')
})
criterion('S2-15', 'withdraw before review, during revision and while invited', async (u, view) => {
  for (const action of ['', 'revise', 'offer']) {
    if (action) await fresh(u)
    await submit(u, view)
    if (action) await u.click(action)
    await view('candidate', 'people')
    await u.click('ask-withdraw')
    await u.absent('accept-role')
    await view('write', 'people')
    await u.click('honour-withdraw')
    await u.absent('reveal')
    await view('candidate', 'people')
    await u.contains('Withdrawn')
    await u.absent('resubmit')
    await u.absent('accept-role')
  }
  await fresh(u)
  await submit(u, view)
  await u.click('offer')
  await view('candidate', 'people')
  await u.click('decline-role')
  await u.contains('Declined')
  await u.excludes('Withdrawn')
  await u.absent('accept-role')
  await u.absent('resubmit')
  await view('write', 'people')
  await u.absent('record-credit')
  await u.absent('reveal')
})
criterion('S3-02', 'compare a rejected proposal and a declined role', async (u, view) => {
  for (const role of [false, true]) {
    if (role) await fresh(u)
    await submit(u, view, role ? 'panel' : 'lab')
    await u.click(role ? 'offer' : 'reject')
    await view('candidate', 'people')
    if (role) await u.click('decline-role')
    await u.contains('Declined')
    await u.absent('accept-role')
    await u.absent('confirm-coConfirmed')
    await view('write', 'people')
    await u.absent('record-credit')
    await view('guest', 'programme')
    await u.excludes('Comet')
  }
})
criterion('S3-08', 'expire an offer and issue a new invitation', async (u, view) => {
  await submit(u, view)
  await u.select('invite-length', '30 s')
  await u.click('offer')
  await view('candidate', 'people')
  await u.visible('accept-role')
  await view('write', 'people')
  await u.click('expire-invite')
  await view('candidate', 'people')
  await u.contains('Expired')
  await u.absent('accept-role')
  await view('write', 'people')
  await u.click('renew-offer')
  await u.absent('renew-offer')
  await view('candidate', 'people')
  await u.click('accept-role')
  await u.visible('confirm-coConfirmed')
})
criterion(
  'S3-22',
  'keep code delivery and paid ticket review mutually exclusive',
  async (u, view) => {
    for (const paid of [false, true]) {
      if (paid) await fresh(u)
      await submit(u, view)
      await u.click('offer')
      await view('candidate', 'people')
      await u.click('accept-role')
      await u.click('confirm-coConfirmed')
      await view('write', 'people')
      await u.click('ready')
      await u.open('seats')
      await u.click('second')
      await view('buyer', 'seats')
      await u.click('book')
      await view('write', 'seats')
      await u.click('release-one')
      await view('buyer', 'seats')
      await u.contains('Seat confirmed')
      await view('tickets', 'access')
      await u.absent('record-code')
      await u.absent('paid-review')
      await u.excludes('DEMO-01')
      await view('write', 'people')
      await u.click('record-credit')
      await view('tickets', 'access')
      if (paid) {
        await u.click('paid-review')
        await u.disabled('record-code')
        await u.click('no-adjustment')
        await u.contains('Order unchanged', 'paid-status')
        await u.absent('redeem')
      } else {
        await u.click('record-code')
        await u.disabled('paid-review')
        await u.contains('DEMO-01')
        await u.click('redeem')
        await u.disabled('redeem')
      }
    }
  },
)
criterion(
  'S4-11',
  'compare touching slots with and without a mandatory buffer',
  async (u, view) => {
    await view('write', 'release')
    for (const [buffer, time, blocked] of [
      ['0', '14:59', true],
      ['0', '15:00', false],
      ['10', '15:00', true],
      ['10', '15:10', false],
    ] as const) {
      await u.select('buffer', buffer)
      await u.select('nextStart', time)
      const warning = 'Confirmed overlap or missing changeover'
      if (blocked) await u.contains(warning)
      else await u.excludes(warning)
      await u.click('plan-pair')
      if (blocked) await u.disabled('urgent')
      else if (!u.usesPartnerFeed) await expect(u.field('urgent')).toBeEnabled()
    }
    await u.select('nextStart', '15:09')
    await u.contains('Confirmed overlap or missing changeover')
    await u.click('plan-pair')
    await u.disabled('urgent')
    await u.select('buffer', '0')
    await u.select('setupMinutes', '10')
    await u.contains('Mandatory setup')
    await u.click('plan-pair')
    await u.disabled('urgent')
    await u.select('nextStart', '15:10')
    await u.excludes('Confirmed overlap or missing changeover')
    await u.click('plan-pair')
    if (!u.usesPartnerFeed) await expect(u.field('urgent')).toBeEnabled()
  },
)
criterion(
  'S4-13',
  'recalculate shared availability after the overlap disappears',
  async (u, view) => {
    await view('write', 'release')
    await u.select('atlas-begin', '13:00')
    await u.select('atlas-end', '15:00')
    await u.select('comet-begin', '14:00')
    await u.select('comet-end', '16:00')
    await u.click('check-cast')
    await u.contains('14:00 – 15:00', 'cast-common')
    await u.visible('use-common')
    await u.select('comet-begin', '15:00')
    await u.absent('cast-common')
    await u.click('check-cast')
    await u.contains('0 / 60 min', 'cast-gap')
    await u.absent('use-common')
    await u.open('operations')
    await u.select('op-area', 'invitations')
    await u.contains('Availability missing')
    await u.as('candidate')
    await u.click('x-accept')
    await u.select('availableFrom', '18:00')
    await u.click('x-send-window')
    await u.contains('Available from 18:00 · proposed 15:00', 'availability-warning')
    await u.as('write')
    await u.click('x-check-release')
    await u.contains('Available from 18:00 · proposed 15:00', 'release-warning')
  },
)
criterion('F1-03', 'export contacts only under an independent grant', async (u, view) => {
  await view('write', 'people')
  await u.addSpeaker('Atlas', 'export@example.test')
  await u.click('reveal')
  await u.absent('private-export')
  await view('head', 'settings')
  await u.click('contact-export')
  await view('write', 'people')
  const tsv = await u.download('private-export')
  expect(tsv).toContain('export@example.test')
  expect(tsv).toContain('W-17')
  await u.contains('TSV', 'contact-history')
  await view('head', 'settings')
  await u.click('contact-export')
  await view('write', 'people')
  await u.absent('private-export')
  await u.visible('reveal')
  await u.open('operations')
  await u.select('op-area', 'directory')
  await u.as('head')
  await u.click('x-grant-reveal')
  await u.as('read')
  await u.click('x-show-1')
  await u.contains('TP-08 · Programme reader · W-17/1', 'my-access')
  await u.absent('x-export-block')
  await u.as('head')
  await u.select('exportBlock', 'W')
  await u.click('x-apply-export')
  await u.as('read')
  const scoped = await u.download('x-export-block')
  expect(scoped).toContain('second@example.test')
  expect(scoped).not.toContain('panel@example.test')
  await u.as('head')
  await u.click('x-revoke-export')
  await u.as('read')
  await u.absent('x-export-block')
  await u.visible('x-show-2')
})
criterion(
  'F5-01',
  'decline one of two appearances and accept a fresh invitation',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('First guest', '')
    await u.addSpeaker('Other guest', '')
    await u.select('claim-target', '1')
    await u.click('invite')
    await view('manual', 'people')
    await u.click('refuse-claim')
    await u.absent('confirm-guestConfirmed')
    await view('write', 'people')
    await u.contains('First guest')
    await u.contains('Other guest')
    await u.select('claim-target', '1')
    await u.click('invite')
    await view('manual', 'people')
    await u.click('claim')
    await u.visible('confirm-guestConfirmed')
    await u.contains('Other guest')
  },
)
