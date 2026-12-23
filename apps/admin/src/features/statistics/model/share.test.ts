import { describe, expect, it } from 'vitest'
import { share } from './share'

const percent = (value: number) => new Intl.NumberFormat('en', { style: 'percent' }).format(value)

describe('share', () => {
  it.each([
    [0, 300, '0%'],
    [3, 1200, '<1%'],
    [2, 200, '1%'],
    [5, 8, '63%'],
    [198, 200, '99%'],
    [299, 300, '>99%'],
    [300, 300, '100%'],
  ])('writes %i of %i as %s', (part, whole, text) => {
    expect(share(part, whole, percent)).toBe(text)
  })

  it('writes no share of nothing', () => {
    expect(share(0, 0, percent)).toBeNull()
  })
})
