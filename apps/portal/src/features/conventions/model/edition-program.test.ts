import { describe, expect, it } from 'vitest'
import { programDaySpans, programHighlights } from './edition-program'

const item = (id: string, startsAt: string, likeCount: number, hours = 1) => ({
  id,
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + hours * 3_600_000).toISOString(),
  likeCount,
})

describe('programHighlights', () => {
  it('takes the most liked items first, an earlier one first where the likes are equal', () => {
    const items = [
      item('a', '2027-06-01T08:00:00.000Z', 3),
      item('b', '2027-06-01T10:00:00.000Z', 9),
      item('c', '2027-06-02T08:00:00.000Z', 3),
      item('d', '2027-06-01T07:00:00.000Z', 3),
    ]

    const highlights = programHighlights(items, 3)

    expect(highlights.liked).toBe(true)
    expect(highlights.items.map((one) => one.id)).toEqual(['b', 'd', 'a'])
  })

  it('leaves out an item nobody likes, while some are liked', () => {
    const items = [
      item('a', '2027-06-01T08:00:00.000Z', 0),
      item('b', '2027-06-01T09:00:00.000Z', 1),
    ]

    expect(programHighlights(items, 3).items.map((one) => one.id)).toEqual(['b'])
  })

  it('takes the first items by their start while nothing is liked yet', () => {
    const items = [
      item('a', '2027-06-02T08:00:00.000Z', 0),
      item('b', '2027-06-01T09:00:00.000Z', 0),
      item('c', '2027-06-01T08:00:00.000Z', 0),
    ]

    const highlights = programHighlights(items, 2)

    expect(highlights.liked).toBe(false)
    expect(highlights.items.map((one) => one.id)).toEqual(['c', 'b'])
  })

  it('has nothing to show of an empty programme', () => {
    expect(programHighlights([], 3)).toEqual({ liked: false, items: [] })
  })
})

describe('programDaySpans', () => {
  it("spans each day of the convention's zone from its first start to its last end, counting its items", () => {
    const items = [
      item('a', '2027-06-01T08:00:00.000Z', 0, 2),
      item('b', '2027-06-01T14:00:00.000Z', 0, 1),
      // Late on the first day in Warsaw, which is still that day there.
      item('c', '2027-06-01T21:30:00.000Z', 0, 1),
      item('d', '2027-06-02T07:00:00.000Z', 0, 3),
    ]

    expect(programDaySpans(items, 'Europe/Warsaw')).toEqual([
      {
        day: '2027-06-01',
        startsAt: '2027-06-01T08:00:00.000Z',
        endsAt: '2027-06-01T22:30:00.000Z',
        count: 3,
      },
      {
        day: '2027-06-02',
        startsAt: '2027-06-02T07:00:00.000Z',
        endsAt: '2027-06-02T10:00:00.000Z',
        count: 1,
      },
    ])
  })

  it('ends a day at its longest item, which need not start last', () => {
    const items = [
      item('a', '2027-06-01T08:00:00.000Z', 0, 10),
      item('b', '2027-06-01T12:00:00.000Z', 0, 1),
    ]

    expect(programDaySpans(items, 'UTC')[0]!.endsAt).toBe('2027-06-01T18:00:00.000Z')
  })
})
