import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'

criterion(
  'D1-01',
  'lock caps and deadline on opening and retain a separate trial',
  async (u, view) => {
    await view('write', 'allocation')
    await u.select('draw-cap', 1)
    await u.select('choice-limit', 2)
    await u.select('cutoffTime', '16:00')
    await u.click('open-round')
    await u.contains('rules locked')
    await u.contains('16:00 Europe/Warsaw')
    for (const id of ['draw-cap', 'choice-limit', 'cutoffTime']) await u.absent(id)
    await fresh(u)
    await view('write', 'allocation')
    await u.visible('draw-cap')
    await u.visible('choice-limit')
    await u.visible('cutoffTime')
    await u.contains('Simulation')
  },
)
criterion('D1-04', 'freeze L02 exactly at the early and late cutoffs', async (u, view) => {
  for (const [before, at] of [
    ['15:30', '16:00'],
    ['19:00', '20:00'],
  ] as const) {
    if (at === '20:00') await fresh(u)
    await view('write', 'allocation')
    await u.select('cutoffTime', at)
    await u.click('open-round')
    await u.select('allocation-time', before)
    await u.click('tick-draw')
    await u.contains('Window still open', 'pilot-status')
    await view('rival', 'allocation')
    await u.visible('reverse')
    await view('write', 'allocation')
    await u.select('allocation-time', at)
    await u.click('tick-draw')
    await u.visible('award')
    await view('rival', 'allocation')
    await u.contains('L02')
    await u.contains('Lists frozen')
    await u.absent('reverse')
  }
})
criterion(
  'D2-02',
  'compare reordered choices with the original frozen draw and replay each',
  async (u, view) => {
    for (const reverse of [false, true]) {
      if (reverse) {
        await fresh(u)
        await view('player', 'allocation')
        await u.click('reverse')
      }
      await view('head', 'allocation')
      await u.click('freeze')
      await u.click('award')
      await u.click('replay')
      await u.contains('Identical result')
      const round: unknown = JSON.parse(await u.download('save-round'))
      expect(round).toMatchObject({
        run: {
          choices: {
            L01: reverse ? ['RPG-202', 'RPG-203'] : ['RPG-203', 'RPG-202'],
            L02: ['RPG-201', 'RPG-204', 'RPG-203'],
          },
        },
        result: {
          people: 21,
          seats: 21,
          first: reverse ? 19 : 18,
          awards: { L01: ['RPG-202'], L02: ['RPG-201'] },
        },
      })
    }
  },
)
criterion(
  'D3-03',
  'meet the minimum for RPG-206 or cancel it and offer alternatives',
  async (u, view) => {
    for (const recruit of [true, false]) {
      if (!recruit) await fresh(u)
      await view('write', 'allocation')
      await u.click('freeze')
      await u.click('award')
      await u.contains('Below minimum')
      if (recruit) {
        for (let n = 0; n < 4 && (await u.field('walk-game').count()); n++)
          await u.click('walk-game')
      }
      await u.click('recruit-limit')
      await u.contains(recruit ? 'Minimum reached' : 'Session cancelled', 'recruit-status')
      await u.disabled('recruit-limit')
      if (!recruit) {
        await view('player', 'allocation')
        await u.visible('alternatives')
        await u.excludes('RPG-206', 'alternatives')
      }
    }
    await fresh(u)
    await view('write', 'allocation')
    await u.click('two-day-list')
    await u.click('freeze')
    await u.click('award')
    await view('player', 'allocation')
    await u.contains('RPG-206', 'active-games')
    await u.total('remaining', 0)
    await view('write', 'allocation')
    await u.click('recruit-limit')
    await view('player', 'allocation')
    await u.total('remaining', 1)
    await u.excludes('RPG-206', 'active-games')
    await u.visible('alternatives')
    await view('write', 'allocation')
    await u.click('freeze')
    await u.click('award')
    await view('player', 'allocation')
    await u.excludes('RPG-206', 'eligible-games')
    await u.excludes('RPG-206', 'active-games')
  },
)
criterion(
  'F8-04',
  'export only aggregate totals without awards or entrant lists',
  async (u, view) => {
    await view('write', 'allocation')
    await u.click('freeze')
    await u.click('award')
    await u.absent('save-round')
    const data: unknown = JSON.parse(await u.download('round-summary'))
    expect(data).toEqual({
      round: expect.any(Number),
      people: 21,
      seats: 21,
      first: 18,
    })
    await u.total('lists', 43)
    await u.total('places', 21)
  },
)
