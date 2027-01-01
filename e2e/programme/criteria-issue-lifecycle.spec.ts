import { criterion } from './criteria'

criterion(
  'S6-01',
  'deliver cancellation context after changing from contact to form with reviews disabled',
  async (u, view) => {
    await view('write', 'reviews')
    await u.select('reviewMode', 'off')
    await u.open('release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('head', 'issues')
    await u.select('issue-channel', 'contact')
    await u.fill('contact-address', 'help@example.test')
    await view('guest', 'item/W-17')
    await u.click('item-issue')
    await u.absent('issue-send')
    await u.contains('help@example.test')
    await view('head', 'issues')
    await u.select('issue-channel', 'form')
    await view('guest', 'item/W-17')
    await u.click('item-issue')
    await u.fill('issue-body', 'Old sign')
    await u.click('issue-send')
    await view('write', 'issues')
    for (const x of ['W-17', 'Cancelled', 'Old sign', '14:00']) await u.contains(x, 'issue-inbox')
  },
)

criterion(
  'S6-10',
  'erase contacts on day thirty for both closure reasons without restoring them on reopen',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('report-contact')
    for (const id of [1, 2]) {
      await view('guest', 'issues')
      await u.select('issue-mode', 'email')
      await u.fill('issue-email', 'contact@example.test')
      await u.fill('issue-body', 'Case ' + id)
      await u.click('issue-send')
      await view('write', 'issues')
      await u.fill('case-note-' + id, 'Team note ' + id)
      await u.click(id === 1 ? 'case-resolve-1' : 'case-reject-2')
    }
    for (const days of [29, 1]) {
      await view('head', 'settings')
      await u.select('retention', 'reports')
      await u.click('after-' + days)
      await u.click('approve-expiry')
      await u.click('run-expiry')
      await view('write', 'issues')
      for (const id of [1, 2]) {
        await u.contains('Team note ' + id, 'issue-inbox')
        await u.contains(id === 1 ? 'resolve' : 'reject', 'issue-inbox')
        if (days === 29) {
          await u.click('reveal-report-' + id)
          await u.contains('report-' + id + '@example.invalid')
        } else {
          await u.absent('reveal-report-' + id)
          await u.click('reopen-' + id)
          await u.absent('reply-' + id)
          await u.absent('reveal-report-' + id)
        }
      }
    }
  },
)

criterion(
  'S6-13',
  'expire case history before the later contact audit and preserve anonymous totals',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('report-contact')
    await view('guest', 'issues')
    await u.select('issue-mode', 'email')
    await u.fill('issue-email', 'a@example.test')
    await u.fill('issue-body', 'Expired content')
    await u.click('issue-send')
    await view('write', 'issues')
    await u.click('case-resolve-1')
    await view('head', 'settings')
    await u.select('retention', 'reports')
    await u.click('after-1')
    await view('write', 'issues')
    await u.click('reveal-report-1')
    for (const days of [365, 1]) {
      await view('head', 'settings')
      await u.click('after-' + days)
      await u.click('approve-expiry')
      await u.click('run-expiry')
      await u.open('issues')
      await u.absent('case-state-1')
      await u.excludes('Expired content')
      await u.total('expired-reports', 1)
      if (days === 365) await u.contains('write', 'report-history')
      else await u.excludes('write', 'report-history')
    }
  },
)

criterion(
  'F10-01',
  'route a barrier in room B to the edition team after assignment removal',
  async (u, view) => {
    await view('guest', 'item/W-17')
    await u.click('room-issue')
    await u.select('issue-room', 'B')
    await u.select('issue-category', 'access')
    await u.click('issue-send')
    await view('write', 'issues')
    await u.contains('Room B', 'issue-inbox')
    await u.contains('Location team', 'team-1')
    await view('head', 'settings')
    await u.click('fallback-room')
    await view('write', 'issues')
    await u.absent('team-1')
    await view('head', 'issues')
    await u.contains('Main organising team', 'team-1')
    await u.contains('Room B', 'issue-inbox')
    await u.contains('Accessibility barrier', 'issue-inbox')
  },
)

criterion(
  'F10-02',
  'link distinct reports without joining private replies or sender histories',
  async (u, view) => {
    for (const actor of ['attendee', 'player'] as const) {
      await view(actor, 'issues')
      await u.select('issue-mode', 'account')
      await u.fill('issue-body', 'Sign ' + actor)
      await u.click('issue-send')
    }
    await view('write', 'issues')
    await u.visible('issue-count-2')
    await u.click('link-case-2')
    await u.click('decision-confirm')
    await u.contains('2', 'issue-count-1')
    await u.absent('issue-count-2')
    for (const [id, actor] of [
      ['1', 'attendee'],
      ['1-2', 'player'],
    ] as const) {
      await u.fill('reply-' + id, 'Answer ' + actor)
      await u.click('send-reply-' + id)
      await u.click('decision-confirm')
    }
    for (const actor of ['attendee', 'player'] as const) {
      await view(actor, 'issues')
      for (const prefix of ['Sign ', 'Answer ']) {
        await u.contains(prefix + actor, 'issue-history')
        await u.excludes(prefix + (actor === 'player' ? 'attendee' : 'player'), 'issue-history')
      }
    }
  },
)
