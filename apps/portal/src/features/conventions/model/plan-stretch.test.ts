import { describe, expect, it } from 'vitest'
import { planStretch } from './plan-stretch'

const items = (...ids: string[]) => ids.map((id) => ({ id }))

describe('planStretch', () => {
  it('runs from the first liked item of a day to the last, through what lies between', () => {
    expect(planStretch(items('a', 'b', 'c', 'd', 'e'), new Set(['b', 'd']))).toEqual([
      null,
      'from',
      'through',
      'to',
      null,
    ])
  })

  it('passes through a liked item between the two ends', () => {
    expect(planStretch(items('a', 'b', 'c'), new Set(['a', 'b', 'c']))).toEqual([
      'from',
      'through',
      'to',
    ])
  })

  it('is no stretch for one liked item', () => {
    expect(planStretch(items('a', 'b', 'c'), new Set(['b']))).toEqual([null, null, null])
  })

  it('is no stretch with nothing liked, and none for likes of other days', () => {
    expect(planStretch(items('a', 'b'), new Set())).toEqual([null, null])
    expect(planStretch(items('a', 'b'), new Set(['x', 'y']))).toEqual([null, null])
  })
})
