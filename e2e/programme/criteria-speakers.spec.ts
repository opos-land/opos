import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'S1-12',
  'keep a manual namesake separate from the linked speaker in MVP 2',
  async (u, view) => {
    await u.atStage(2)
    await view('write', 'people')
    await u.addSpeaker('Atlas', 'demo@example.test')
    await u.absent('invite')
    await view('manual', 'people')
    await u.absent('claim')
    await u.absent('confirm-guestConfirmed')
    await view('attendee', 'reviews')
    await u.select('pilot-rating', 3)
    await u.click('save-rating')
    await view('manual', 'reviews')
    await u.excludes('3 / 5')
    await view('self', 'people')
    await u.contains('Time confirmed')
    await u.open('reviews')
    await u.contains('3 / 5')
  },
)

criterion(
  'S1-15',
  'preserve replies on rename and reset both on a move before cancellation',
  async (u, view) => {
    await view('candidate', 'people')
    await u.fill('why', 'My reason')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.click('offer')
    await view('candidate', 'people')
    await u.click('accept-role')
    await u.click('confirm-coConfirmed')
    await view('write', 'people')
    await u.addSpeaker('Third', '')
    await u.open('release')
    await u.click('publish-all')
    await u.open('people')
    await u.click('edit-0')
    await u.addSpeaker('Corrected', '')
    await u.open('release')
    await u.click('publish-all')
    for (const a of ['candidate', 'self'] as const) {
      await view(a, 'people')
      await u.contains('Time confirmed')
    }
    await view('write', 'release')
    await u.move('C')
    await u.click('urgent')
    for (const [a, key] of [
      ['candidate', 'coConfirmed'],
      ['self', 'confirmed'],
    ] as const) {
      await view(a, 'people')
      await u.visible('confirm-' + key)
    }
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    for (const a of ['candidate', 'self'] as const) {
      await view(a, 'people')
      await u.absent('confirm-confirmed')
      await u.absent('confirm-coConfirmed')
    }
  },
)

criterion(
  'S2-04',
  'review an anonymous talk submission before creating an occurrence',
  async (u, view) => {
    for (const anonymous of [true, false]) {
      if (!anonymous) await fresh(u)
      await view('candidate', 'people')
      await u.select('format', 'talk')
      await u.fill('topic', 'Lanterns')
      await u.fill('why', 'On paper')
      await u.fill('cast-note', 'Game master')
      await u.fill('equipment', 'Projector')
      await u.fill('availability', '16:00')
      await u.fill('language', 'DE')
      if (anonymous) await u.click('no-name')
      await u.click('submit-proposal')
      await u.absent('confirm-coConfirmed')
      await u.absent('accept-role')
      await view('write', 'people')
      for (const m of [
        'Lanterns',
        'Game master',
        'Projector',
        '16:00',
        'DE',
        anonymous ? 'Anon' : 'Comet',
      ])
        await u.contains(m)
      await u.visible('accept-own')
      await u.open('editor')
      await u.excludes('Lanterns')
      await view('guest', 'programme')
      await u.excludes('Lanterns')
    }
  },
)

criterion(
  'S2-06',
  'correct invalid application fields without losing valid answers',
  async (u, view) => {
    await view('write', 'people')
    await u.select('call-format', 'talk')
    await u.fill('extraPrompt', 'Why now?')
    await u.click('open-call')
    await view('candidate', 'people')
    await u.select('format', 'talk')
    await u.fill('equipment', 'Projector')
    for (const [field, bad, good] of [
      ['extraAnswer', '', 'Map'],
      ['topic', '', 'Title'],
      ['role', '', 'Speaker'],
      ['why', '', 'Story'],
      ['language', '', 'PL'],
      ['availability', '24:01', '14:00'],
      ['duration', '1.5', '60'],
      ['duration', '0', '60'],
    ] as const) {
      await u.fill(field, bad)
      await u.click('submit-proposal')
      await u.visible(field + '-error')
      await expect(u.field('equipment')).toHaveValue('Projector')
      await u.fill(field, good)
    }
    await u.click('submit-proposal')
    await u.absent('submit-proposal')
    await view('write', 'people')
    await u.contains('Projector')
    await u.visible('accept-own')
  },
)

criterion(
  'S3-20',
  'record phone confirmation and readiness without linking a namesake',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('Atlas', 'demo@example.test')
    await u.addSpeaker('Atlas', 'demo@example.test')
    await u.click('phone')
    await u.click('ready')
    await view('manual', 'people')
    await u.contains('No linked appearances')
    await u.absent('confirm-guestConfirmed')
    await u.absent('claim')
    await u.absent('accept-role')
    await view('self', 'people')
    await u.contains('W-17 / Atlas')
  },
)

criterion(
  'F5-02',
  'keep a repeated contact address from granting another appearance',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('Atlas', 'same@example.test')
    await u.click('invite')
    await view('manual', 'people')
    await u.click('claim')
    await u.visible('confirm-guestConfirmed')
    await view('write', 'people')
    await u.addSpeaker('Second entry', 'same@example.test')
    await view('manual', 'people')
    await u.absent('claim')
    await u.absent('appearance')
    await u.excludes('Second entry')
    await u.visible('confirm-guestConfirmed')
  },
)
