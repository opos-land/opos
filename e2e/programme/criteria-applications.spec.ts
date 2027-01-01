import { expect } from '@playwright/test'
import { criterion, fresh, type View } from './criteria'
import type { Pilot } from './pilot'

async function reviewOffer(u: Pilot, view: View) {
  for (const act of ['close-request', 'revise', 'expire-invite'] as const) {
    if (act !== 'close-request') {
      await fresh(u)
    }
    await view('candidate', 'people')
    await u.fill('why', 'First')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.click('offer')
    await view('candidate', 'people')
    await u.click('request-change')
    await u.disabled('accept-role')
    await view('write', 'people')
    await u.click(act)
    await view('candidate', 'people')
    if (act === 'close-request') {
      await u.click('accept-role')
      await u.visible('confirm-coConfirmed')
    } else {
      await u.absent('accept-role')
      if (act === 'revise') await u.visible('resubmit')
    }
  }
}

async function reviewDescription(u: Pilot, view: View) {
  for (const act of ['accept-change', 'close-request'] as const) {
    if (act === 'close-request') {
      await fresh(u)
    }
    await view('candidate', 'people')
    await u.fill('why', 'Original description')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.click('offer')
    await view('candidate', 'people')
    await u.click('accept-role')
    await u.click('confirm-coConfirmed')
    await view('write', 'release')
    await u.click('publish-all')
    await u.open('copies')
    const original = await u.download('export-public')
    await view('candidate', 'people')
    await u.click('request-change')
    await view('write', 'people')
    await u.click('revise')
    await view('candidate', 'people')
    await u.fill('revision', 'Final description')
    await u.click('resubmit')
    await view('write', 'people')
    await u.contains('Final description')
    await u.click(act)
    await u.contains(act === 'accept-change' ? 'Final description' : 'Original description')
    await view('candidate', 'people')
    await u.contains('Time confirmed')
    await u.contains('Published')
    await u.open('programme')
    await u.contains('Comet')
    await view('write', 'copies')
    expect(await u.download('export-public')).toBe(original)
  }
}

async function checkApplicationLimits(u: Pilot, view: View) {
  for (const kind of ['talk', 'panel', 'full'] as const) {
    if (kind !== 'talk') {
      await fresh(u)
    }
    await view('write', 'import')
    await u.fill(
      'sheet',
      Array.from({ length: 994 }, (_, i) => 'EX-' + (100 + i) + '\tMeeting ' + i).join('\n'),
    )
    await u.click('preview')
    await u.click('stage-rows')
    await u.open('release')
    await u.disabled('repeat')
    if (kind === 'full') {
      await u.open('people')
      for (let i = 0; i < 9; i++) await u.addSpeaker('Speaker ' + i, '')
    }
    await view('candidate', 'people')
    await u.select('format', kind === 'talk' ? 'talk' : 'panel')
    await u.fill('why', 'Last submission')
    await u.click('submit-proposal')
    await view('write', 'people')
    await u.contains('Last submission')
    if (kind === 'talk') {
      await u.click('accept-own')
      await u.contains('Item limit reached')
      await u.visible('accept-own')
      await u.contains('Last submission')
    } else if (kind === 'full') {
      await u.disabled('offer')
      await u.contains('Speaker limit reached')
    } else {
      await u.click('offer')
      await view('candidate', 'people')
      await u.visible('accept-role')
    }
  }
}

criterion(
  'S2-13',
  'block acceptance during a correction and keep or replace the offer',
  reviewOffer,
)

criterion(
  'S2-14',
  'apply or close corrected text without changing the accepted appearance',
  reviewDescription,
)

criterion(
  'S2-22',
  'retain an application when occurrence and cast limits block acceptance',
  checkApplicationLimits,
)

criterion(
  'S3-09',
  'keep expired invitations closed when a correction request is pending',
  reviewOffer,
)

criterion(
  'S3-12',
  'preserve slot replies and public data across both correction decisions',
  reviewDescription,
)

criterion(
  'S3-13',
  'distinguish a full edition from a full cast when issuing a role offer',
  checkApplicationLimits,
)
