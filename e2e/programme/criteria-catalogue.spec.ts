import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion('P2-11', 'recover broken TSV rows after rejecting an empty file', async (u, view) => {
  await view('write', 'import')
  const file = async (x: string) =>
    await u.field('load-sheet').setInputFiles({
      name: 'demo.tsv',
      mimeType: 'text/tab-separated-values',
      buffer: Buffer.from(x),
    })
  await file('')
  await u.contains('Invalid file')
  await expect(u.field('load-sheet')).toBeFocused()
  await file('R-12\tPanel example\nW-17\tXX')
  await u.contains('No source version')
  await u.contains('Check the ID or row')
  await u.fill('sheet', 'R-12\tPanel example\nW-17\tFixed')
  await u.click('preview')
  await u.excludes('Check the ID or row')
  await u.click('stage-rows')
  await u.open('release')
  await u.contains('Panel example')
  await u.contains('Fixed')
  await expect(u.page.locator('tr').filter({ hasText: /Panel example|Fixed/ })).toHaveCount(2)
  await u.open('import')
  await u.contains(
    '0 new · 2 changed · 0 conflict · 2 missing · 0 unchanged · 0 invalid',
    'import-receipts',
  )
})

criterion(
  'P4-20',
  'return focus to the last of 1000 distinct results with repeated titles',
  async (u, view) => {
    await view('guest', 'explore')
    const count = await u.page.locator('[id^="result-"]').count()
    expect(count).toBe(6)
    await view('write', 'import')
    await u.fill(
      'sheet',
      Array.from({ length: 1000 - count }, (_, i) => 'EX-' + (100 + i) + '\tRepeated title').join(
        '\n',
      ),
    )
    await u.click('preview')
    await u.click('stage-rows')
    await u.open('release')
    await u.click('publish-all')
    await view('guest', 'explore')
    const ids = await u.page.locator('[id^="result-"]').evaluateAll((els) => els.map((e) => e.id))
    expect(ids).toHaveLength(1000)
    expect(new Set(ids).size).toBe(1000)
    const last = ids.at(-1)!
    await u.click(last)
    await u.visible('item-detail')
    await u.page.goBack()
    await expect(u.field(last)).toBeFocused()
  },
)

criterion('P5-03', 'remove the last like and follow the empty schedule action', async (u, view) => {
  await view('player', 'item/W-17')
  await u.click('detail-like')
  await u.open('programme')
  await u.select('view', 'mine')
  await u.visible('pilot-like')
  await u.absent('like-R-12')
  await u.select('view', 'all')
  await u.visible('like-R-12')
  await u.open('agenda')
  await u.click('agenda-W-17')
  await u.click('detail-like')
  await u.open('agenda')
  await u.contains('Like an item to add it to your schedule.')
  await u.click('plan-more')
  await u.visible('find-item')
})

criterion(
  'P5-09',
  'preserve one like and the change time across independent releases',
  async (u, view) => {
    await view('attendee', 'programme')
    await u.contains('Remove like', 'pilot-like')
    await view('write', 'import')
    await u.fill('sheet', 'W-17\tRenamed title')
    await u.click('preview')
    await u.click('stage-rows')
    await u.open('release')
    await u.click('repeat')
    await u.click('publish-all')
    await view('attendee', 'item/W-17')
    await u.contains('Renamed title', 'item-detail')
    await u.contains('Remove like', 'pilot-like')
    await u.contains('Like this item', 'like-W-18')
    const stamp = (await u.text('item-detail')).match(/Last published change[^\n]+/)![0]
    await u.open('agenda')
    await u.visible('agenda-W-17')
    await u.absent('agenda-W-18')
    await view('write', 'editor')
    await u.click('edit-P-02')
    await u.fill('slot-title', 'Second change')
    await u.click('slot-save')
    await u.open('release')
    await u.click('publish-all')
    await view('attendee', 'item/W-17')
    await u.contains(stamp, 'item-detail')
    await u.contains('Second change')
  },
)

criterion(
  'P6-10',
  'reimport a public table without accepting private data or schedule edits',
  async (u, view) => {
    await view('partner', 'copies')
    const data = await u.download('export-table')
    expect(data).not.toMatch(/@|W01|T-A\b/)
    await view('write', 'import')
    const file = async (x: string) => {
      await u.field('load-sheet').setInputFiles({
        name: 'demo.tsv',
        mimeType: 'text/tab-separated-values',
        buffer: Buffer.from(x),
      })
      await u.visible('file-ready')
    }
    await file(data)
    await u.contains('Unchanged')
    await u.excludes('Changed')
    await file(data.replace(/W-17\t[^\t]+\t[^\t]+\t14:00/, 'W-17\tNew Title\tMon\t21:00'))
    expect(await u.field('sheet').inputValue()).not.toContain('21:00')
    await u.contains('Changed')
    await u.click('stage-rows')
    await u.open('release')
    await u.contains('New Title')
    await u.click('publish-all')
    await u.open('copies')
    const data2 = await u.download('export-table')
    expect(data2).toContain('W-17\tNew Title\tSat\t14:00')
    expect(data2.split('\n').map((l) => l.split('\t')[0])).toEqual(
      data.split('\n').map((l) => l.split('\t')[0]),
    )
  },
)

criterion(
  'F3-04',
  'publish two partner instructions and acknowledge only one copy',
  async (u, view) => {
    const providers = [
      ['L-09', 'FirstCo', '14:15'],
      ['P-02', 'SecondCo', '09:30'],
    ] as const
    await view('write', 'settings')
    if (!(await u.field('enable-external').isChecked())) await u.click('enable-external')
    await u.select('entryDraft', 'external')
    await u.click('defaults')
    for (const [id, label, time] of providers) {
      await u.open('copies')
      await u.select('partnerItem', id)
      await u.fill('provider', label)
      await u.fill('partner-open', time)
      await u.click('partner-stage')
      await u.open('release')
      await u.click('publish-all')
    }
    await view('partner', 'copies')
    const data = await u.download('export-table')
    await u.click('copy-4')
    await u.disabled('copy-4')
    await expect(u.field('copy-5')).toBeEnabled()
    for (const [id, label, time] of providers) {
      const row = data.split('\n').find((l) => l.startsWith(id + '\t'))
      expect(row).toContain(label)
      expect(row).toContain(time)
      await view('guest', 'item/' + id)
      await u.contains(label, 'item-detail')
      await u.contains(time, 'item-detail')
    }
  },
)

criterion(
  'F3-05',
  'preserve a booked occurrence when a replayed file omits it and contradicts a key',
  async (u, view) => {
    await view('attendee', 'item/W-17')
    const url = u.page.url()
    await u.contains('Seat confirmed', 'item-detail')
    await view('write', 'import')
    for (let i = 0; i < 2; i++) {
      await u.field('load-sheet').setInputFiles({
        name: 'replay.tsv',
        mimeType: 'text/tab-separated-values',
        buffer: Buffer.from('P-02\tCollision\tatlas\nR-12\tAdventure'),
      })
      await u.visible('file-ready')
      await u.contains('IDs disagree')
      await u.contains('Missing')
      if (!i) {
        await u.click('stage-rows')
        await u.open('release')
        await u.click('publish-all')
        await u.open('import')
      }
    }
    await view('attendee', 'item/W-17')
    expect(u.page.url()).toBe(url)
    await u.contains('Seat confirmed', 'item-detail')
    await u.excludes('Collision')
    await u.open('programme')
    await u.contains('Adventure')
  },
)
