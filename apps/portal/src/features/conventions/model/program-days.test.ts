import { describe, expect, it } from 'vitest'
import { openDay, programDays } from './program-days'

const at = (startsAt: string) => ({ startsAt })

describe('programDays', () => {
  it('groups items by the day of the convention, in their order', () => {
    const items = [
      at('2027-06-01T08:00:00Z'),
      at('2027-06-01T10:00:00Z'),
      at('2027-06-02T08:00:00Z'),
    ]

    expect(programDays(items, 'Europe/Warsaw')).toEqual([
      { day: '2027-06-01', items: [items[0], items[1]] },
      { day: '2027-06-02', items: [items[2]] },
    ])
  })

  it('counts the day in the zone of the convention, not in UTC', () => {
    const lateAtNight = at('2027-06-01T22:30:00Z')

    expect(programDays([lateAtNight], 'Europe/Warsaw')[0]?.day).toBe('2027-06-02')
    expect(programDays([lateAtNight], 'America/New_York')[0]?.day).toBe('2027-06-01')
  })

  it('has no days without items', () => {
    expect(programDays([], 'Europe/Warsaw')).toEqual([])
  })
})

describe('openDay', () => {
  const days = ['2027-06-01', '2027-06-02', '2027-06-03']

  it('opens the day asked for when the programme has it', () => {
    expect(openDay(days, '2027-06-03', '2027-06-02')).toBe('2027-06-03')
  })

  it('opens today when no day is asked for, or one the programme does not have', () => {
    expect(openDay(days, null, '2027-06-02')).toBe('2027-06-02')
    expect(openDay(days, '2027-07-15', '2027-06-02')).toBe('2027-06-02')
    expect(openDay(days, 'yesterday', '2027-06-02')).toBe('2027-06-02')
  })

  it('opens the first day before the edition and after it', () => {
    expect(openDay(days, null, '2027-05-20')).toBe('2027-06-01')
    expect(openDay(days, null, '2027-06-09')).toBe('2027-06-01')
  })

  it('opens nothing in a programme with no days', () => {
    expect(openDay([], null, '2027-06-02')).toBeUndefined()
  })
})
