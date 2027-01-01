import { expect } from '@playwright/test'
import { criterion } from './criteria'

function row(file: string, id: string) {
  const rows = file
    .split(/\r?\n/)
    .map((line) => line.split('\t'))
    .filter((cells) => cells[0] === id)
  expect(rows, id).toHaveLength(1)
  return rows[0] ?? []
}

criterion(
  'P1-01',
  'keep a saved move and the unrelated title private after reopening the editor',
  async (u, view) => {
    await view('write', 'release')
    await u.move()
    await u.open('editor')
    await u.open('release')
    await u.visible('discard')
    await u.contains('Internal draft')
    await view('attendee', 'item/W-17')
    await u.contains('14:00', 'item-detail')
    await u.excludes('14:30', 'item-detail')
    await u.contains('Remove', 'detail-like')
    await u.open('agenda')
    await u.visible('agenda-W-17')
    await u.contains('14:00')
    await u.excludes('14:30')
    await u.absent('deliver-W-17')
    await view('guest', 'programme')
    await u.contains('v3')
    await u.open('item/P-02')
    await u.contains('Lore', 'item-detail')
    await u.excludes('Internal draft', 'item-detail')
    await u.open('copies')
    await u.contains('No changes to show')
    await u.absent('open-v4')
  },
)

criterion(
  'P2-09',
  'round-trip a public TSV and publish only the corrected title',
  async (u, view) => {
    await view('guest', 'copies')
    const before = await u.download('export-table')
    const original = row(before, 'W-17')
    expect(original[8]).toBe('3')
    const changed = original.slice()
    changed[1] = 'Updated'
    changed[3] = '22:00'
    changed[5] = 'B'
    changed[6] = 'Other'
    await view('write', 'import')
    await u.field('load-sheet').setInputFiles({
      name: 'change.tsv',
      mimeType: 'text/tab-separated-values',
      buffer: Buffer.from(before.replace(original.join('\t'), changed.join('\t'))),
    })
    await u.click('stage-rows')
    await view('guest', 'copies')
    expect(await u.download('export-table')).toBe(before)
    await view('write', 'release')
    await u.click('publish-all')
    await view('guest', 'copies')
    const after = row(await u.download('export-table'), 'W-17')
    expect(after[1]).toBe('Updated')
    expect(after.slice(2, 8)).toEqual(original.slice(2, 8))
    expect(after[8]).toBe('4')
    expect(after.slice(10)).toEqual(original.slice(10))
  },
)

criterion(
  'P3-04',
  'retain each item timestamp through two releases and refuse an empty release',
  async (u, view) => {
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await u.click('publish-all')
    await u.disabled('publish-all')
    await view('guest', 'item/W-17')
    await u.contains('12:04', 'item-detail')
    await u.contains('14:00', 'item-detail')
    await u.open('item/P-02')
    await u.contains('12:05', 'item-detail')
    await u.open('copies')
    await u.contains('v5')
    await u.contains('v4')
    await u.absent('open-v6')
    await u.contains('14:00 A → 14:30 C')
    await u.excludes('v6')
  },
)

criterion(
  'P3-11',
  'apply a sheet twice and publish a single repeat without overwriting local work',
  async (u, view) => {
    await view('write', 'import')
    await u.click('preview')
    await u.click('stage-rows')
    await u.click('preview')
    await u.disabled('stage-rows')
    await u.contains('Internal draft')
    await u.contains('Missing')
    await u.open('release')
    await u.click('publish-all')
    await view('partner', 'copies')
    const copy = await u.download('export-public')
    expect(copy).toContain('W-18')
    expect(copy).toContain('L-09')
    expect(copy).toContain('R-12')
    expect(copy).toContain('Internal draft')
    expect(copy).not.toContain('Lore II')
    const table = await u.download('export-table')
    expect(row(table, 'W-18')[8]).toBe('4')
    expect(row(table, 'P-02')[1]).toBe('Internal draft')
    expect(row(table, 'L-09')[1]).toBe('Legends')
    expect(row(table, 'R-12')[1]).toBe('RPG')
  },
)

criterion(
  'P3-13',
  'authorise one revision without changing the external source or booking provider',
  async (u, view) => {
    for (const source of ['sheet', 'partner']) {
      const title = 'Correction from ' + source
      await view('write', 'settings')
      await u.select('sourceEdit', source)
      await u.click('change-source')
      await u.open('release')
      await u.fill('item-name', title)
      await u.click('save-name')
      await u.disabled('publish-all')
      await view('partner', 'copies')
      await u.absent('go-release')
      await view('write', 'release')
      // The driver handles the one-release exception for the partner convention.
      if (!u.usesPartnerFeed) await u.click('source-override')
      await u.click('publish-all')
      await expect(u.field('source-override')).not.toBeChecked()
      await u.open('settings')
      await expect(u.field('sourceEdit')).toHaveValue(source)
      await view('guest', 'item/L-09')
      await u.contains('Partner sign-up', 'item-detail')
      await u.open('item/W-17')
      await u.contains(title, 'item-detail')
    }
  },
)

criterion(
  'F2-03',
  'release both linked moves together and keep unrelated titles private',
  async (u, view) => {
    await view('write', 'release')
    await u.fill('item-name', 'Private')
    await u.click('save-name')
    await u.open('editor')
    await u.click('move-first')
    await u.absent('release-linked')
    await u.click('move-second')
    await u.disabled('release-linked')
    await u.click('confirm-linked')
    await u.open('release')
    if (u.usesPartnerFeed) await u.click('source-override')
    await u.click('release-linked')
    await view('guest', 'programme')
    await u.excludes('Private')
    await u.excludes('Internal draft')
    await u.contains('v4')
    await u.open('copies')
    const table = await u.download('export-table')
    expect(row(table, 'W-17')[5]).toBe('C')
    expect(row(table, 'P-02')[5]).toBe('A')
    await view('write', 'release')
    await u.contains('Private')
    await u.contains('Internal draft')
  },
)

criterion(
  'F11-01',
  'follow a cancelled link after closure and open the earlier archive',
  async (u, view) => {
    await view('guest', 'item/W-17')
    const link = u.page.url()
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await u.click('cancel-item')
    await u.click('confirm-cancel')
    await view('head', 'settings')
    await u.click('archive-open')
    await u.click('finish-edition')
    await u.click('close-edition')
    await view('guest', 'item/W-17')
    await u.contains('Cancelled', 'item-detail')
    expect(u.page.url()).toBe(link)
    await u.open('copies')
    await u.visible('open-v4')
    await u.click('open-v4')
    await u.contains('14:30')
    await expect(u.page.getByRole('row').filter({ hasText: 'W-17' }).first()).toContainText(
      'Published',
    )
  },
)

criterion(
  'F12-03',
  'apply one remaining addition once and reconcile the released TSV',
  async (u, view) => {
    await view('write', 'import')
    await u.click('one-slot')
    await u.fill('sheet', 'X-1\tNew one\nX-2\tNew two\nW-17\tPanel edit')
    await u.click('preview')
    await u.total('remaining-items', 1)
    await u.click('include-X-2')
    await u.click('stage-rows')
    await u.click('preview')
    await u.total('remaining-items', 0)
    await u.disabled('stage-rows')
    await u.open('release')
    await u.click('publish-all')
    await view('guest', 'copies')
    const file = await u.download('export-table')
    expect(row(file, 'X-2')[1]).toBe('New two')
    expect(row(file, 'W-17')[1]).toBe('Panel edit')
    expect(file).not.toContain('X-1\t')
  },
)
