import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { criterion } from './criteria'

criterion(
  'P4-01',
  'browse current and past edition programmes from the public directory',
  async (u, view) => {
    await view('guest', 'explore')
    for (const edition of ['current', 'past']) {
      await u.click('edition-' + edition)
      await u.contains('Europe/Warsaw', 'edition-list')
      const times = await u
        .field('edition-list')
        .locator('time')
        .evaluateAll((nodes) => nodes.map((el) => el.getAttribute('datetime')))
      expect(times.length).toBeGreaterThan(2)
      expect(times).toEqual([...times].sort())
      await u.click('edition-W-17')
      await u.absent('detail-like')
      await u.absent('detail-alert')
      const url = u.page.url()
      expect(url).toContain(edition === 'past' ? 'past/W-17' : 'item/W-17')
      await u.page.goBack()
      await u.visible('edition-W-17')
      await u.click('edition-W-17')
      expect(u.page.url()).toBe(url)
      await u.open('explore')
    }
  },
)

criterion(
  'P4-02',
  'combine all eight public filters and repeat from the keyboard in Polish',
  async (u, view) => {
    await view('attendee', 'explore')
    for (const keyboard of [false, true]) {
      if (keyboard) {
        await u.click('search-language')
        await expect(u.page.locator('html')).toHaveAttribute('lang', 'pl')
        const catalogue = await readFile(
          new URL('../../packages/i18n/locales/pl.po', import.meta.url),
          'utf8',
        )
        for (const [actor, term] of [
          ['self', 'speaker'],
          ['head', 'head organizer'],
        ] as const) {
          const translation = catalogue.split('msgid "' + term + '"\nmsgstr "')[1]?.split('"')[0]
          expect(translation).toBeTruthy()
          await expect(u.field('actor').locator('option[value="' + actor + '"]')).toContainText(
            translation!,
            { ignoreCase: true },
          )
        }
      }
      for (const [key, value] of Object.entries({
        day: 'Sat',
        time: '14:00',
        building: 'Castle',
        room: 'A',
        topic: 'Maps',
        block: 'W',
        lang: 'pl',
        entry: 'workshop',
      })) {
        const id = 'facet-' + key
        if (keyboard) {
          await u.field(id).focus()
          const label = await u
            .field(id)
            .locator('option[value="' + value + '"]')
            .innerText()
          await u.field(id).press(label.charAt(0).toLowerCase())
          await expect(u.field(id)).toHaveValue(value)
        } else await u.select(id, value)
      }
      await expect(u.field('results-count')).toHaveText(/· 1$/)
      await u.visible('result-W-17')
      if (!keyboard) {
        await u.click('search-language')
        await u.visible('result-W-17')
        await expect(u.field('facet-room')).toHaveValue('A')
        await u.click('search-language')
      }
      await u.select('facet-room', 'B')
      await u.visible('empty-results')
      await u.field('find-clear').press('Enter')
      await expect(u.field('results-count')).toHaveText(/· 6$/)
      await expect(u.field('facet-room')).toHaveValue('all')
    }
  },
)

criterion(
  'P4-04',
  'return to a scoped result by browser or link and share only its public URL',
  async (u, view) => {
    await view('tenant', 'explore')
    await u.fill('find-item', 'R-12')
    await u.select('facet-room', 'C')
    await u.click('find-go')
    const result = u.field('result-R-12')
    for (const back of [true, false]) {
      await result.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const top = await result.evaluate((el) => el.getBoundingClientRect().top)
      await u.click('result-R-12')
      await u.visible('return-results')
      const tab = await u.page.context().newPage()
      await tab.goto(u.page.url())
      await expect(tab.locator('#item-detail')).toContainText('R-12')
      await expect(tab.locator('#model')).toHaveValue(await u.field('model').inputValue())
      await expect(tab.locator('#return-results')).toHaveCount(0)
      await tab.close()
      if (back) await u.page.goBack()
      else await u.click('return-results')
      await expect(result).toBeFocused()
      await expect(u.field('find-item')).toHaveValue('R-12')
      await expect(u.field('facet-room')).toHaveValue('C')
      await expect
        .poll(async () =>
          Math.abs((await result.evaluate((el) => el.getBoundingClientRect().top)) - top),
        )
        .toBeLessThan(5)
    }
  },
)

criterion(
  'P4-07',
  'follow the original public link through a move and a different title release',
  async (u, view) => {
    await view('write', 'release')
    await u.click('seed-repeat')
    await view('guest', 'item/W-18')
    const repeat = await u.field('item-detail').innerText()
    await u.open('item/W-17')
    const link = u.page.url()
    await view('write', 'release')
    await u.move()
    for (const v of [3, 4, 5]) {
      if (v > 3) {
        await view('write', 'release')
        await u.click(v === 4 ? 'urgent' : 'publish-all')
      }
      await view('guest', 'item/W-17')
      expect(u.page.url()).toBe(link)
      await u.contains('v' + v)
      await u.contains('14:00', 'item-detail')
      if (v > 3) {
        await u.contains('14:30', 'item-detail')
        await u.contains('12:04', 'item-detail')
      } else await u.excludes('14:30', 'item-detail')
    }
    await u.open('item/P-02')
    await u.contains('12:05', 'item-detail')
    await u.open('item/W-18')
    for (const text of ['17:00', 'Cartography']) {
      expect(repeat).toContain(text)
      await u.contains(text, 'item-detail')
    }
    await u.excludes('12:05', 'item-detail')
  },
)

criterion(
  'P5-12',
  'allow likes until the edition boundary then confirm removal without replacement',
  async (u, view) => {
    await view('player', 'explore')
    for (const [time, id] of [
      ['before', 'W-17'],
      ['after', 'P-02'],
      ['last', 'L-09'],
      ['end', 'R-12'],
    ] as const) {
      await u.open('explore')
      await u.select('like-clock', time)
      await u.click('result-' + id)
      await u.visible('item-detail')
      await u.contains(id, 'item-detail')
      if (time === 'end') await u.absent('detail-like')
      else await u.click('detail-like')
    }
    await u.open('agenda')
    for (const id of ['W-17', 'P-02', 'L-09']) await u.visible('agenda-' + id)
    await u.click('agenda-W-17')
    await u.click('detail-like')
    await u.click('keep-like')
    await u.click('detail-like')
    await u.click('remove-final')
    await u.absent('detail-like')
    await u.open('agenda')
    await u.absent('agenda-W-17')
    await u.visible('agenda-P-02')
  },
)

criterion(
  'P6-14',
  'assign app and print independently and acknowledge only the app as partner',
  async (u, view) => {
    await view('write', 'release')
    await u.move()
    await u.click('urgent')
    await view('write', 'copies')
    await u.select('app-owner', 'partner')
    await u.select('print-owner', 'door')
    await u.click('assign-copies')
    await view('partner', 'copies')
    await u.click('ack-app')
    await u.absent('ack-print')
    await u.absent('go-release')
    await u.absent('private-export')
    await view('write', 'copies')
    await u.contains('partner · Confirmed', 'task-app')
    await u.contains('door · Pending', 'task-print')
    await u.contains('Pending', 'task-door')
  },
)

criterion(
  'F3-01',
  'restrict a partner proposal to its assigned occurrence and accept it privately',
  async (u, view) => {
    await view('partner', 'copies')
    await u.select('partner-target', 'P-02')
    await u.absent('partner-title')
    await u.disabled('suggest')
    await u.absent('go-release')
    await u.select('partner-target', 'L-09')
    await u.fill('partner-title', 'Partner edit')
    await u.click('suggest')
    await view('write', 'copies')
    await u.click('accept-partner')
    await u.open('release')
    await u.contains('Partner edit')
    await view('guest', 'item/L-09')
    await u.excludes('Partner edit', 'item-detail')
  },
)
