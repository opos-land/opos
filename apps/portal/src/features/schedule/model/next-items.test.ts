import { describe, expect, it } from 'vitest'
import { editionKey, itemsByEdition, nextItems } from './next-items'

const item = (id: string, startsAt: string, endsAt: string, edition = '2027') => ({
  id,
  startsAt,
  endsAt,
  edition: { slug: edition },
  tenant: { slug: 'convention-a' },
})

const now = new Date('2027-02-13T12:00:00.000Z')

describe('nextItems', () => {
  it('keeps the items that have not ended, the soonest first, and no more than asked for', () => {
    const items = [
      item('later', '2027-02-13T15:00:00.000Z', '2027-02-13T16:00:00.000Z'),
      item('ended', '2027-02-13T10:00:00.000Z', '2027-02-13T11:00:00.000Z'),
      item('running', '2027-02-13T11:30:00.000Z', '2027-02-13T12:30:00.000Z'),
      item('next', '2027-02-13T13:00:00.000Z', '2027-02-13T14:00:00.000Z'),
      item('last', '2027-02-14T09:00:00.000Z', '2027-02-14T10:00:00.000Z'),
    ]

    expect(nextItems(items, now).map((each) => each.id)).toEqual(['running', 'next', 'later'])
    expect(nextItems(items, now, 1).map((each) => each.id)).toEqual(['running'])
  })

  it('is empty when every liked item has ended', () => {
    expect(
      nextItems([item('ended', '2027-02-13T10:00:00.000Z', '2027-02-13T11:00:00.000Z')], now),
    ).toEqual([])
  })
})

describe('itemsByEdition', () => {
  it('counts the liked items of each edition, the ended ones too', () => {
    const counts = itemsByEdition([
      item('a', '2027-02-13T10:00:00.000Z', '2027-02-13T11:00:00.000Z'),
      item('b', '2027-02-13T13:00:00.000Z', '2027-02-13T14:00:00.000Z'),
      item('c', '2026-02-13T13:00:00.000Z', '2026-02-13T14:00:00.000Z', '2026'),
    ])

    expect(counts.get(editionKey('convention-a', '2027'))).toBe(2)
    expect(counts.get(editionKey('convention-a', '2026'))).toBe(1)
    expect(counts.get(editionKey('convention-b', '2027'))).toBeUndefined()
  })
})
