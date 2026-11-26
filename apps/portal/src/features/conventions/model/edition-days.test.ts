import { describe, expect, it } from 'vitest'
import { editionDays } from './edition-days'

const edition = { startsAt: '2027-06-01T08:00:00Z', endsAt: '2027-06-03T18:00:00Z' }
const before = new Date('2027-05-01T12:00:00Z')

describe('editionDays', () => {
  it('lists each day of the edition, from its first to its last', () => {
    expect(editionDays(edition, 'Europe/Warsaw', before)).toEqual([
      { day: '2027-06-01', today: false },
      { day: '2027-06-02', today: false },
      { day: '2027-06-03', today: false },
    ])
  })

  it('counts the days in the zone of the convention, not in UTC', () => {
    const late = { startsAt: '2027-06-01T22:30:00Z', endsAt: '2027-06-02T21:00:00Z' }

    expect(editionDays(late, 'Europe/Warsaw', before).map(({ day }) => day)).toEqual(['2027-06-02'])
    expect(editionDays(late, 'America/New_York', before).map(({ day }) => day)).toEqual([
      '2027-06-01',
      '2027-06-02',
    ])
  })

  it('marks today while the edition runs, by the clock of the convention', () => {
    // Half past ten in the evening in UTC is already the second of June in Warsaw.
    const days = editionDays(edition, 'Europe/Warsaw', new Date('2027-06-01T22:30:00Z'))

    expect(days.filter(({ today }) => today).map(({ day }) => day)).toEqual(['2027-06-02'])
  })

  it('marks no day before the edition and none after it', () => {
    for (const now of ['2027-05-31T12:00:00Z', '2027-06-04T12:00:00Z']) {
      expect(editionDays(edition, 'Europe/Warsaw', new Date(now)).some(({ today }) => today)).toBe(
        false,
      )
    }
  })

  it('neither loses nor doubles a day when the clocks change', () => {
    // Warsaw sets its clocks back on the last Sunday of October: that day lasts 25 hours.
    const autumn = { startsAt: '2027-10-30T08:00:00Z', endsAt: '2027-11-01T17:00:00Z' }

    expect(editionDays(autumn, 'Europe/Warsaw', before).map(({ day }) => day)).toEqual([
      '2027-10-30',
      '2027-10-31',
      '2027-11-01',
    ])
  })

  it('is one day for an edition that starts and ends on the same day', () => {
    const oneDay = { startsAt: '2027-06-01T08:00:00Z', endsAt: '2027-06-01T18:00:00Z' }

    expect(editionDays(oneDay, 'Europe/Warsaw', before)).toEqual([
      { day: '2027-06-01', today: false },
    ])
  })
})
