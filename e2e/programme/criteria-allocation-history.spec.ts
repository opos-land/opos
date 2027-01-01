import { expect } from '@playwright/test'
import { criterion, fresh } from './criteria'
import type { Pilot } from './pilot'

type Draw = {
  run: {
    order: string[]
    submitted: Record<string, string[]>
    choices: Record<string, string[]>
    excluded: Record<string, string[]>
    prior: Record<string, number>
    reset: boolean
  }
  result: { awards: Record<string, string[]> }
}
async function frozenDraw(u: Pilot): Promise<Draw> {
  const draw = JSON.parse(await u.download('save-round')) as Draw
  expect(draw.run.order).toHaveLength(43)
  expect(Object.keys(draw.result.awards).sort()).toEqual([...draw.run.order].sort())
  return draw
}

criterion(
  'D2-01',
  'recount a frozen draw and verify that calculation alone issues no seats',
  async (u, view) => {
    await view('head', 'allocation')
    await u.click('freeze')
    await u.total('lists', 43)
    await u.total('recipients', 21)
    await u.total('firstChoices', 18)
    await u.total('places', 21)
    await u.total('empty', 3)
    await view('player', 'allocation')
    await u.contains('Awaiting the first published draw')
    await view('head', 'allocation')
    await u.click('award')
    const { run, result } = await frozenDraw(u)
    const entries = Object.entries(result.awards)
    const first = entries.filter(
      ([id, games]) => games[0] !== undefined && games.includes(run.submitted[id]?.[0] ?? ''),
    )
    const places = entries.flatMap(([, games]) => games)
    expect(entries.filter(([, games]) => games.length)).toHaveLength(21)
    expect(first).toHaveLength(18)
    expect(places).toHaveLength(21)
    const capacity = [4, 5, 3, 4, 4, 4].reduce((sum, seats) => sum + seats, 0)
    expect(capacity - places.length).toBe(3)
  },
)

criterion(
  'D2-04',
  'exclude only the overlapping presenter choice and retain other eligible entries',
  async (u, view) => {
    await view('head', 'allocation')
    await u.click('busy-L01')
    await u.click('freeze')
    await u.click('award')
    const { run, result } = await frozenDraw(u)
    expect(run.excluded.L01).toEqual(['RPG-202'])
    expect(run.choices.L01).toEqual(['RPG-203'])
    expect(Object.values(run.choices).some((list) => list.includes('RPG-202'))).toBe(true)
    expect(result.awards.L01).not.toContain('RPG-202')
    await view('player', 'allocation')
    await u.visible('excluded-RPG-202')
  },
)

criterion(
  'F8-02',
  'track two losses and a win under both priority policies and isolate categories',
  async (u, view) => {
    for (const policy of ['edition', 'points']) {
      if (policy === 'points') await fresh(u)
      await view('head', 'allocation')
      await u.select('rule', policy)
      await u.click('scoped-history')
      async function nextRound() {
        await u.click('freeze')
        await u.click('award')
        return frozenDraw(u)
      }
      const first = await nextRound()
      const second = await nextRound()
      const third = await nextRound()
      const fourth = await nextRound()
      const losses = first.run.order.filter(
        (id) =>
          !first.run.prior[id] &&
          [first, second].every(
            (draw) => draw.run.choices[id]?.length && draw.result.awards[id]?.length === 0,
          ) &&
          third.result.awards[id]?.length,
      )
      expect(losses.length).toBeGreaterThan(0)
      expect(third.run.reset).toBe(true)
      for (const id of losses) {
        expect(second.run.prior[id]).toBe(1)
        expect(third.run.prior[id]).toBe(policy === 'points' ? 2 : 1)
        expect(fourth.run.prior[id]).toBeUndefined()
      }
      await u.select('category', 'lab')
      await u.click('scoped-history')
      await u.total('prior-count', 0)
    }
  },
)
