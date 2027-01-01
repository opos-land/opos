import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'P1-05',
  'reject an obsolete save in the second editor and recover',
  async (u, view, popup) => {
    await view('write', 'release')
    const p = await popup('second-desk')
    await p.locator('#other-time').selectOption('15:00')
    await u.move()
    await p.locator('#other-save').click()
    await expect(p.locator('#conflict')).toContainText('Newer version')
    await p.locator('#other-refresh').click()
    await p.locator('#other-time').selectOption('15:00')
    await p.locator('#other-save').click()
    await expect(p.locator('#other-status')).toContainText('Draft saved in C')
  },
)
criterion(
  'P1-06',
  'retain invalid intervals privately and correct across midnight',
  async (u, view) => {
    await u.atStage(1)
    await view('write', 'editor')
    await u.click('add-slot')
    await u.fill('slot-title', 'Night session')
    await u.select('slot-day', 'Sat')
    await u.fill('slot-time', '23:45')
    await u.select('end-day', 'Sat')
    for (const time of ['23:45', '00:30']) {
      await u.fill('end-time', time)
      await u.click('slot-save')
      await u.contains('End must follow start')
      await u.click('saved-slot-link')
    }
    await u.select('end-day', 'Sun')
    await u.click('slot-save')
    await u.excludes('End must follow start')
    await u.contains('Night session', 'saved-slot')
    await view('guest', 'programme')
    await u.excludes('Night session')
  },
)
criterion('P2-03', 'reject conflicting source IDs and repeated targets', async (u, view) => {
  await view('write', 'import')
  await u.select('sheet-source', '1')
  await u.fill('sheet', 'P-02\tUnsafe title\tatlas')
  await u.click('preview')
  await u.contains('IDs disagree')
  await u.disabled('stage-rows')
  await u.fill('sheet', 'W-17\tFirst duplicate\nW-17\tSecond duplicate')
  await u.click('preview')
  await u.contains('Check the ID or row')
  await u.disabled('stage-rows')
  await u.open('editor')
  await u.excludes('Unsafe title')
  await u.excludes('duplicate')
  await u.open('import')
  await u.fill('sheet', 'FOREIGN-17\tForeign title\tatlas')
  await u.click('preview')
  await u.disabled('stage-rows')
  await u.contains('Unavailable ID')
  await u.excludes('Foreign title')
  for (const [source, code] of [
    ['1', 'W-17'],
    ['2', 'L-09'],
  ] as const) {
    await u.select('sheet-source', source)
    await u.fill('sheet', '\tSource title ' + source + '\tatlas')
    await u.click('preview')
    await expect(u.page.locator('tr').filter({ hasText: 'Source title ' + source })).toContainText(
      code,
    )
    await u.click('stage-rows')
  }
  await u.open('release')
  await u.contains('Source title 1')
  await u.contains('Source title 2')
})
criterion(
  'P2-16',
  'refuse an excessive selection and stage only the chosen new rows and edits',
  async (u, view) => {
    await view('write', 'import')
    await u.click('one-slot')
    await u.fill('sheet', 'X-1\tFirst title\nX-2\tSecond title\nW-17\tChanged title')
    await u.click('preview')
    for (const code of ['X-1', 'X-2']) {
      await expect(u.field('include-' + code)).not.toBeChecked()
      await u.click('include-' + code)
    }
    await u.disabled('stage-rows')
    await u.contains('Item limit reached')
    await u.click('include-X-1')
    await u.click('stage-rows')
    const deferred = await u.download('deferred')
    expect(deferred).toContain('X-1')
    expect(deferred).not.toMatch(/X-2|W-17/)
    await u.open('editor')
    await u.contains('Second title')
    await u.contains('Changed title')
    await u.excludes('First title')
    await view('write', 'operations')
    await u.select('op-area', 'batch')
    await u.contains('950 / 1000', 'batch-capacity')
    await u.select('batchFilter', 'new')
    for (let i = 0; i < 5; i++) {
      await u.click('x-select-page')
      await u.click('x-next')
    }
    const codes = await u.field('batch-selected').innerText()
    expect(codes.match(/N-\d+/g)).toHaveLength(50)
    await u.select('batchSort', 'descending')
    await u.select('batchFilter', 'all')
    expect(await u.field('batch-selected').innerText()).toBe(codes)
    await u.click('x-apply-batch')
    await u.contains('200 updates · 50 additions · 30 deferred', 'batch-receipt')
    await u.contains('1000 / 1000', 'batch-capacity')
    await u.click('x-next-batch')
    await u.disabled('x-select-first')
    await u.click('x-apply-batch')
    await u.contains('200 updates · 0 additions · 80 deferred', 'batch-receipt')
    await fresh(u)
    await view('write', 'operations')
    await u.select('op-area', 'batch')
    await u.click('x-select-first')
    await u.click('x-edits')
    await u.click('x-apply-batch')
    await u.contains('200 updates · 0 additions · 80 deferred', 'batch-receipt')
    await u.contains('950 / 1000', 'batch-capacity')
  },
)
criterion('P3-20', 'distinguish an independent pair from a linked release', async (u, view) => {
  await view('head', 'editor')
  await u.click('move-first')
  await u.click('move-second')
  await u.contains('Both rooms must move together')
  await u.click('independent')
  await u.disabled('independent')
  await u.disabled('release-linked')
  await u.click('confirm-linked')
  await u.disabled('confirm-linked')
  if (u.usesPartnerFeed) {
    await u.open('release')
    await u.disabled('release-linked')
    await u.click('source-override')
  }
  await expect(u.field('release-linked')).toBeEnabled()
  await u.click('release-linked')
  await u.open('release')
  await u.contains('v4')
  await view('write', 'operations')
  await u.select('op-area', 'moves')
  await u.click('x-suggest')
  await u.click('x-split')
  await u.disabled('x-release-W-17')
  await u.click('acceptRisk')
  await u.click('x-release-W-17')
  await u.contains('v4 · W-17 B', 'live-slots')
  await u.click('x-third')
  await u.select('linkLeft', 'P-02')
  await u.select('linkRight', 'R-12')
  await u.click('x-link-moves')
  await u.disabled('x-release-P-02')
  await u.disabled('x-release-R-12')
  await u.click('x-release-L-09')
  await u.contains('v5', 'live-slots')
  await u.contains('L-09 A', 'live-slots')
})
criterion(
  'P4-03',
  'search public values and keep private titles and contacts out of results',
  async (u, view) => {
    await view('write', 'people')
    await u.addSpeaker('Unpublished guest', 'hidden@example.test')
    await view('guest', 'explore')
    for (const query of ['Cartography', 'Atlas', 'Room A', 'W-17']) {
      await u.fill('find-item', query)
      await u.click('find-go')
      await u.visible('result-W-17')
    }
    for (const query of ['Internal draft', 'hidden@example.test', 'Unpublished guest']) {
      await u.fill('find-item', query)
      await u.click('find-go')
      await u.visible('empty-results')
    }
    await view('write', 'import')
    await u.fill('sheet', 'W-18\tCartography\tHiddenExt')
    await u.click('preview')
    await u.click('stage-rows')
    await u.open('release')
    await u.click('publish-all')
    await view('guest', 'explore')
    await u.fill('find-item', 'Cartography')
    await u.click('find-go')
    for (const id of ['W-17', 'W-18']) {
      await u.visible('result-' + id)
      await expect(u.field('result-' + id)).toHaveAttribute(
        'href',
        '#/pilot/item/' + id + '?model=' + (await u.field('model').inputValue()),
      )
    }
    for (const privateValue of ['HiddenExt', 'hidden@example.test']) {
      await u.fill('find-item', privateValue)
      await u.click('find-go')
      await u.visible('empty-results')
    }
  },
)
criterion('P4-21', 'check the five minute refresh and manual recovery', async (u, view) => {
  await u.page.clock.install()
  await view('guest', 'programme')
  await u.click('watch-release')
  await u.click('fail-refresh')
  await u.page.clock.fastForward(295000)
  await u.excludes('Last known version', 'poll-state')
  await u.page.clock.fastForward(5100)
  await u.contains('Last known version', 'poll-state')
  await u.click('fail-refresh')
  await u.click('refresh-release')
  await u.excludes('Last known version', 'poll-state')
})
criterion('P5-04', 'remove one like without removing another account’s choice', async (u, view) => {
  await view('player', 'programme')
  await u.click('pilot-like')
  await u.open('agenda')
  await u.visible('agenda-W-17')
  await view('attendee', 'agenda')
  await u.visible('agenda-W-17')
  await expect(u.field('channel-W-17')).toBeVisible()
  await view('guest', 'programme')
  expect(await u.text()).toMatch(/Likes\s+2/)
  await view('player', 'programme')
  await u.click('pilot-like')
  await u.open('agenda')
  await u.absent('agenda-W-17')
  await view('attendee', 'agenda')
  await u.visible('agenda-W-17')
  await u.visible('channel-W-17')
  await view('guest', 'programme')
  await u.absent('go-agenda')
  expect(await u.text()).toMatch(/Likes\s+1/)
})
criterion('P5-18', 'restore a like without renewing the reminder', async (u, view) => {
  await view('attendee', 'item/W-17')
  await u.select('channel-W-17', 'email')
  await u.click('detail-like')
  await u.absent('channel-W-17')
  await u.click('detail-like')
  await expect(u.field('channel-W-17')).toHaveValue('off')
  await view('player', 'item/W-17')
  await u.click('detail-like')
  await expect(u.field('channel-W-17')).toHaveValue('off')
  await u.excludes('Average', 'item-detail')
  await u.open('agenda')
  await u.visible('agenda-W-17')
  await u.excludes('Seat confirmed')
  await u.open('reviews')
  await expect(u.field('pilot-rating')).toHaveValue('')
  await u.excludes('Average')
  await u.excludes('Saved rating')
})
criterion(
  'P6-07',
  'keep the like when reminders stop and suppress cancellation after a renewed like',
  async (u, view) => {
    await view('attendee', 'agenda')
    await u.select('channel-W-17', 'portal')
    await u.select('channel-W-17', 'off')
    await u.visible('agenda-W-17')
    await u.select('channel-W-17', 'email')
    await u.open('programme')
    await u.click('pilot-like')
    await u.click('pilot-like')
    await u.open('agenda')
    await expect(u.field('channel-W-17')).toHaveValue('off')
    await u.open('item/W-17')
    await expect(u.field('channel-W-17')).toHaveValue('off')
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('attendee', 'agenda')
    await u.visible('agenda-W-17')
    await u.absent('deliver-W-17')
    await u.absent('delivered-W-17')
    await u.open('copies')
    await u.absent('notice-4')
    await u.open('item/W-17')
    await u.absent('detail-alert')
    await u.absent('channel-W-17')
  },
)
criterion('P6-21', 'deliver only the chosen channel after a move', async (u, view) => {
  for (const mode of ['off', 'portal', 'email']) {
    if (mode !== 'off') await fresh(u)
    await view('attendee', 'item/W-17')
    await u.select('channel-W-17', mode)
    await u.open('agenda')
    await expect(u.field('channel-W-17')).toHaveValue(mode)
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('attendee', 'agenda')
    if (mode === 'off') await u.absent('deliver-W-17')
    else {
      await u.click('deliver-W-17')
      await u.contains(mode === 'portal' ? 'Portal only' : 'Portal and email', 'delivered-W-17')
      await u.absent('deliver-W-17')
    }
    await view('guest', 'item/W-17')
    await u.contains('14:30', 'item-detail')
  }
})
criterion(
  'F3-02',
  'merge only the imported title while keeping the local time',
  async (u, view) => {
    await view('write', 'import')
    await u.fill('sheet', 'W-17\tNew public title\t\t15:30')
    await u.click('preview')
    await expect(u.field('take-time-W-17')).not.toBeChecked()
    await u.click('merge-W-17')
    await view('guest', 'item/W-17')
    await u.excludes('New public title')
    await u.contains('14:00', 'item-detail')
    await view('write', 'release')
    await u.click('publish-all')
    await view('guest', 'item/W-17')
    await u.contains('New public title')
    await u.contains('14:00', 'item-detail')
    await u.excludes('15:30', 'item-detail')
  },
)
