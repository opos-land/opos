import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'
import { readFile } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
// Insert a row into the uncompressed template and update the ZIP directory.
function fillWorkbook(book: Buffer) {
  const directory = book.readUInt32LE(book.length - 6)
  const offset = book.indexOf('</sheetData>')
  expect(offset).toBeGreaterThan(0)
  const row = Buffer.from(
    '<row r="2">' +
      ['W-17', 'Łódź', '14:00', '15:00']
        .map((v, i) => '<c r="' + 'ABCD'[i] + '2" t="inlineStr"><is><t>' + v + '</t></is></c>')
        .join('') +
      '</row>',
  )
  for (let p = directory; p < book.length - 22; p += 46 + book.readUInt16LE(p + 28)) {
    const local = book.readUInt32LE(p + 42)
    if (local > offset) {
      book.writeUInt32LE(local + row.length, p + 42)
      continue
    }
    const start = local + 30 + book.readUInt16LE(local + 26)
    const end = start + book.readUInt32LE(local + 18)
    if (end <= offset) continue
    const sum = crc32(
      Buffer.concat([book.subarray(start, offset), row, book.subarray(offset, end)]),
    )
    for (const i of [local + 14, p + 16]) {
      book.writeUInt32LE(sum, i)
      book.writeUInt32LE(end - start + row.length, i + 4)
      book.writeUInt32LE(end - start + row.length, i + 8)
    }
  }
  book.writeUInt32LE(directory + row.length, book.length - 6)
  return Buffer.concat([book.subarray(0, offset), row, book.subarray(offset)])
}
criterion(
  'P2-04',
  'resolve matching candidates by keyboard and round trip their working identities',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    const upload = async (name: string, buffer: Buffer) => {
      await u.field('x-file').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
      await u.contains(name, 'filename')
    }
    await u.click('x-suggest')
    await u.field('x-preview').press('Enter')
    await u.field('x-compare').press('Enter')
    await u.contains('W-17', 'preview')
    await u.contains('W-18', 'preview')
    await u.field('x-match').press('Enter')
    await u.field('x-create').press('Enter')
    await u.field('x-apply').press('Enter')
    const work = await u.download('x-export')
    expect(work).toContain('W-17\tMatched')
    expect(work).toContain('W-19\tNew run')
    await upload('working.tsv', Buffer.from(work))
    await u.click('x-preview')
    await u.contains('0 changes', 'preview')
  },
)
criterion(
  'P2-08',
  'apply 994 additions and edit at the limit of 1000 distinct working IDs',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    await u.click('x-bulk')
    await u.click('x-preview')
    await u.click('x-apply')
    await u.contains('1000', 'counts')
    await u.click('x-more')
    await u.click('x-preview')
    await u.disabled('x-apply')
    await u.click('x-edit')
    await u.click('x-preview')
    await u.click('x-apply')
    const work = await u.download('x-export')
    const ids = work
      .trim()
      .split('\n')
      .slice(1)
      .map((l) => l.split('\t')[0])
    expect(ids).toHaveLength(1000)
    expect(new Set(ids).size).toBe(1000)
    expect(work).toContain('W-17\tRevised')
  },
)
criterion(
  'P2-13',
  'fill the workbook template and compare both CSV dialects with TSV and XLSX',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    const upload = async (name: string, buffer: Buffer) => {
      await u.field('x-file').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
      await u.contains(name, 'filename')
    }
    const [download] = await Promise.all([u.page.waitForEvent('download'), u.click('x-template')])
    const template = await readFile(await download.path())
    expect(template.subarray(0, 2).toString()).toBe('PK')
    const book = fillWorkbook(template)
    let first = ''
    for (const sep of ['\t', ',', ';', '']) {
      if (first) {
        await fresh(u)
        await view('write', 'operations')
        await u.select('op-area', 'files')
      }
      const rows = [
        ['ID', 'Title', 'Start', 'End'],
        ['W-17', 'Łódź', '14:00', '15:00'],
      ]
      await upload(
        sep ? (sep === '\t' ? 'sample.tsv' : 'sample.csv') : 'sample.xlsx',
        sep ? Buffer.from(rows.map((r) => r.join(sep)).join('\n')) : book,
      )
      await u.click('x-preview')
      await u.contains('W-17 Łódź 14:00–15:00', 'preview')
      const result = await u.text('preview')
      if (first) expect(result).toBe(first)
      first = result
    }
  },
)
criterion(
  'P2-14',
  'remap custom columns and invalidate a preview on source changes',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    const upload = async (name: string, buffer: Buffer) => {
      await u.field('x-file').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
      await u.contains(name, 'filename')
    }
    await u.click('x-custom')
    await u.click('x-preview')
    await u.contains('Ambiguous', 'op-note')
    await u.select('map', 'Subject')
    await u.click('x-preview')
    await u.contains('Mapped', 'preview')
    await u.excludes('Ignore', 'preview')
    await u.select('sheetName', 'Second')
    await u.click('x-apply')
    await u.contains('Outdated', 'op-note')
    await u.click('x-csv')
    await u.click('x-preview')
    await u.select('separator', 'comma')
    await u.click('x-apply')
    await u.contains('Outdated', 'op-note')
    await upload(
      'public.tsv',
      Buffer.from(
        'ID\tTitle\tDay\tTime (Europe/Warsaw)\tBuilding\tRoom\tSpeakers\tStatus\tVersion\tPublished\tLanguage\tRoom label\tPartner\tDirections\nW-17\tNew title\tSun\t22:00\tCastle\tD\tPrivate\topen\t3\t12:00\tEN\tHall\tProvider\tRoute',
      ),
    )
    await u.click('x-preview')
    await u.contains('New title', 'preview')
    await u.excludes('22:00', 'preview')
    await u.contains('14:00', 'preview')
  },
)
criterion(
  'P2-19',
  'resume and download at hour 23 and expire all review actions at hour 24',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    await u.click('x-edit')
    await u.click('x-preview')
    await u.click('x-leave')
    await u.select('hour', '23')
    await u.click('x-resume')
    await u.click('selected')
    expect(await u.download('x-download')).toContain('W-17')
    await u.select('hour', '24')
    await u.absent('preview')
    await u.absent('x-download')
    await u.absent('x-apply')
    await u.click('x-edit')
    await u.click('x-preview')
    await u.contains('Revised', 'preview')
  },
)
criterion(
  'S4-02',
  'resolve ambiguous rooms in a group and reject stale source mappings',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'files')
    await u.click('x-rooms')
    await u.click('x-preview')
    await u.contains('Unique C', 'preview')
    await u.contains('Ambiguous', 'preview')
    await u.select('mapping', 'East')
    await u.click('x-map')
    await u.click('x-apply')
    await u.click('x-rooms')
    await u.click('x-preview')
    await u.contains('East', 'preview')
    await u.contains('W-17 liked', 'counts')
    await u.contains('W-18', 'preview')
    await u.contains('ext-2', 'preview')
    await u.contains('0 changes', 'preview')
    await u.click('x-change')
    await u.click('x-map')
    await u.contains('Outdated', 'op-note')
    const rows = (await u.download('x-export')).split('\n')
    expect(rows.find((x) => x.startsWith('W-17\t'))).toContain('ext-1\tEast')
    expect(rows.find((x) => x.startsWith('W-18\t'))).toContain('ext-2\tEast')
    await u.as('attendee')
    await u.contains('W-17 Cartography East', 'file-plan')
    await u.excludes('W-18', 'file-plan')
  },
)
