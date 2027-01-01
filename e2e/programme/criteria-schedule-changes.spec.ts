import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'P1-03',
  'filter saved changes and inspect a cancelled occurrence as a reader',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'records')
    await u.select('recordsFilter', 'pending')
    await u.contains('P-02', 'records-list')
    await u.excludes('W-17', 'records-list')
    await u.select('recordsFilter', 'all')
    await u.field('x-record-W-17').focus()
    await u.field('x-record-W-17').press('Enter')
    await u.visible('recordTitle')
    await u.click('x-list')
    await u.as('read')
    await u.click('x-record-P-02')
    await u.contains('Internal draft', 'saved-record')
    await u.absent('recordTitle')
    await u.absent('x-save-record')
    await u.click('x-list')
    await u.click('x-record-L-09')
    await u.contains('Cancelled', 'saved-record')
    await u.as('write')
    await u.absent('x-save-record')
    await u.contains('v3 · 1 pending', 'records-summary')
  },
)

criterion(
  'P1-08',
  'isolate an unfinished form across language and editor changes and clear old directions',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'records')
    await u.click('x-record-W-17')
    await u.fill('recordTitle', 'Unsent')
    await u.click('x-language')
    await u.click('x-list')
    await u.click('x-record-W-17')
    await expect(u.field('recordTitle')).toHaveValue('Unsent')
    await u.click('x-language')
    await u.as('peer')
    await expect(u.field('recordTitle')).toHaveValue('Cartography')
    await u.as('write')
    await u.contains('East lift', 'draft-route')
    await u.select('recordRoom', 'B')
    await u.excludes('East lift', 'draft-route')
    await u.click('x-save-record')
    await u.as('read')
    await u.contains('Unsent', 'saved-record')
    await u.contains('Room B', 'saved-record')
    await u.excludes('East lift', 'saved-record')
  },
)

criterion(
  'P2-01',
  'reconcile the same sheet twice without replacing a local change or publishing',
  async (u, view) => {
    await view('write', 'import')
    await u.click('preview')
    await u.click('stage-rows')
    await u.contains('1 new · 1 changed · 1 conflict · 2 missing', 'import-receipts')
    await u.click('preview')
    await u.click('record-noop')
    await u.contains('0 new · 0 changed · 1 conflict · 2 missing · 2 unchanged', 'import-receipts')
    await u.contains('L-09, R-12', 'import-receipts')
    await u.contains('Internal draft')
    await expect(u.page.locator('tbody tr').filter({ hasText: 'W-18' })).toHaveCount(1)
    await view('guest', 'copies')
    const data = await u.download('export-table')
    expect(data).toMatch(/W-17\tCartography\t/)
    expect(data).not.toContain('W-18')
    expect(
      data
        .split('\n')
        .find((row) => row.startsWith('W-17\t'))
        ?.split('\t')[8],
    ).toBe('3')
  },
)

criterion(
  'P2-06',
  'invalidate a handover preview and transfer authority only on successful first release',
  async (u, view) => {
    await view('head', 'operations')
    await u.select('op-area', 'handover')
    await u.contains('A · OPOS', 'authority')
    for (const mode of ['C', 'D', 'B']) {
      await u.as('write')
      await u.click('x-preview-feed')
      await u.as('head')
      await u.select('nextSource', mode)
      await u.click('x-impact')
      await u.contains('W-17', 'impact')
      await u.click('x-transfer')
      await u.as('write')
      await u.disabled('x-stage-feed')
      await u.contains(mode + ' ·', 'authority')
    }
    await u.click('x-preview-feed')
    await u.click('x-stage-feed')
    await u.disabled('x-first-release')
    await u.click('confirmSource')
    await u.click('x-first-release')
    await u.contains('B ·', 'authority')
    await u.contains('v0', 'authority')
    await u.click('x-fix-room')
    await u.click('x-first-release')
    await u.contains('A · OPOS · v1', 'authority')
    await u.disabled('x-first-release')
    await u.as('partner')
    await u.absent('x-first-release')
    await u.absent('x-stage-feed')
  },
)

criterion(
  'P3-05',
  'prevent either half of a filtered swap from being released alone',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'moves')
    await u.click('x-swap')
    for (const id of ['W-17', 'P-02']) {
      await u.select('moveScope', id)
      await u.disabled('x-release-' + id)
      await u.contains('v3', 'live-slots')
    }
    await u.click('x-compare-moves')
    await u.contains('W-17 · A → C', 'compare-slots')
    await u.contains('P-02 · C → A', 'compare-slots')
    await u.click('x-release-pair')
    await u.contains('v4 · W-17 C · P-02 A', 'live-slots')
    await u.disabled('x-release-pair')
  },
)

criterion(
  'P3-09',
  'back out and then cancel one occurrence while retaining its links and repeat likes',
  async (u, view) => {
    await view('write', 'release')
    await u.click('seed-repeat')
    await view('attendee', 'item/W-18')
    await u.click('detail-like')
    await u.open('item/W-17')
    const link = u.page.url()
    await view('write', 'release')
    await u.click('cancel-item')
    await u.click('abort-cancel')
    await u.absent('confirm-cancel')
    await expect(u.field('save-name')).toBeEnabled()
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await u.absent('save-name')
    await view('attendee', 'item/W-17')
    expect(u.page.url()).toBe(link)
    await u.contains('14:00', 'item-detail')
    await u.contains('Cancelled', 'item-detail')
    await u.visible('item-issue')
    await u.open('agenda')
    await u.contains('Cancelled')
    await u.visible('agenda-W-17')
    await u.visible('agenda-W-18')
    await u.click('agenda-W-18')
    await u.contains('Remove', 'detail-like')
    await u.excludes('Cancelled', 'item-detail')
  },
)

criterion(
  'F1-02',
  'revoke scheduling after restoring edition scope and retain a private edit',
  async (u, view) => {
    await view('head', 'settings')
    await u.click('block-access')
    await view('write', 'release')
    await u.absent('go-editor')
    await view('head', 'settings')
    await u.click('block-access')
    await view('write', 'release')
    await u.visible('go-editor')
    await u.fill('item-name', 'Edited title')
    await u.click('save-name')
    await view('head', 'settings')
    await u.click('scheduleGrant')
    await view('write', 'release')
    await u.absent('go-editor')
    await u.disabled('repeat')
    await u.contains('Edited title')
    await u.disabled('plan-pair')
  },
)
