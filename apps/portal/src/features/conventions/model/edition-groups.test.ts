import { type ListedEdition } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { daysUntil, editionGroups, underWay } from './edition-groups'

const edition = (id: string, startsAt: string, endsAt: string, timezone = 'Europe/Warsaw') =>
  ({
    id,
    slug: id,
    name: id,
    startsAt,
    endsAt,
    venueCity: null,
    tenant: { slug: 'convention-a', name: 'Convention A', timezone, logo: null },
  }) as ListedEdition

const now = new Date('2027-02-13T10:00:00.000Z')

describe('editionGroups', () => {
  it('groups the coming editions by the month they start in, in the order they come', () => {
    const groups = editionGroups(
      [
        edition('a', '2027-03-06T08:00:00.000Z', '2027-03-07T18:00:00.000Z'),
        edition('b', '2027-03-19T08:00:00.000Z', '2027-03-21T18:00:00.000Z'),
        edition('c', '2027-04-23T08:00:00.000Z', '2027-04-25T18:00:00.000Z'),
      ],
      'coming',
      now,
    )

    expect(groups.map((group) => [group.key, group.editions.map((e) => e.id)])).toEqual([
      ['2027-03', ['a', 'b']],
      ['2027-04', ['c']],
    ])
  })

  it('puts the editions under way first, in a group of their own', () => {
    const groups = editionGroups(
      [
        edition('running', '2027-02-12T08:00:00.000Z', '2027-02-14T18:00:00.000Z'),
        edition('later', '2027-02-26T08:00:00.000Z', '2027-02-28T18:00:00.000Z'),
      ],
      'coming',
      now,
    )

    expect(groups.map((group) => [group.key, group.editions.map((e) => e.id)])).toEqual([
      ['now', ['running']],
      ['2027-02', ['later']],
    ])
  })

  it('reads the month in the zone of the convention, not in UTC', () => {
    // 23:30 UTC on 31 March is already April in Warsaw, and still March in New York.
    const startsAt = '2027-03-31T23:30:00.000Z'
    const endsAt = '2027-04-02T18:00:00.000Z'

    expect(editionGroups([edition('a', startsAt, endsAt)], 'coming', now)[0]!.key).toBe('2027-04')
    expect(
      editionGroups([edition('a', startsAt, endsAt, 'America/New_York')], 'coming', now)[0]!.key,
    ).toBe('2027-03')
  })

  it('groups the past editions by year, and names none of them as under way', () => {
    const groups = editionGroups(
      [
        edition('a', '2026-09-11T08:00:00.000Z', '2026-09-13T18:00:00.000Z'),
        edition('b', '2026-06-05T08:00:00.000Z', '2026-06-07T18:00:00.000Z'),
        edition('c', '2025-09-12T08:00:00.000Z', '2025-09-14T18:00:00.000Z'),
      ],
      'past',
      now,
    )

    expect(groups.map((group) => [group.key, group.editions.map((e) => e.id)])).toEqual([
      ['2026', ['a', 'b']],
      ['2025', ['c']],
    ])
  })
})

describe('underWay', () => {
  it('holds from the start of an edition until its end', () => {
    const running = { startsAt: '2027-02-12T08:00:00.000Z', endsAt: '2027-02-14T18:00:00.000Z' }

    expect(underWay(running, new Date('2027-02-12T07:59:00.000Z'))).toBe(false)
    expect(underWay(running, new Date('2027-02-12T08:00:00.000Z'))).toBe(true)
    expect(underWay(running, new Date('2027-02-14T18:00:00.000Z'))).toBe(false)
  })
})

describe('daysUntil', () => {
  it('counts the calendar days of the convention, whatever the hours', () => {
    // Late on the 30th in Warsaw; the edition starts in the morning of 12 February: 13 days.
    const late = new Date('2027-01-30T22:30:00.000Z')
    expect(daysUntil('2027-02-12T08:00:00.000Z', 'Europe/Warsaw', late)).toBe(13)
    expect(daysUntil('2027-02-12T08:00:00.000Z', 'Europe/Warsaw', now)).toBe(-1)
    expect(
      daysUntil('2027-02-13T20:00:00.000Z', 'Europe/Warsaw', new Date('2027-02-13T05:00:00.000Z')),
    ).toBe(0)
  })
})
