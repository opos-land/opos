import { describe, expect, it } from 'vitest'
import { readWallTime } from './wall-time'

describe('readWallTime of a date and time', () => {
  const read = (text: string) => readWallTime(text, 'date-time')

  it('reads the way the panel shows it in either language', () => {
    expect(read('12.05.2027 10:00')).toBe('2027-05-12T10:00')
    expect(read('2027-05-12 10:00')).toBe('2027-05-12T10:00')
  })

  it('reads what is pasted from elsewhere: a native field, a sentence in Polish, seconds', () => {
    expect(read('2027-05-12T10:00')).toBe('2027-05-12T10:00')
    expect(read('2027-05-12T10:00:30')).toBe('2027-05-12T10:00')
    expect(read('12.05.2027, 10:00')).toBe('2027-05-12T10:00')
    expect(read('  12.05.2027   10:00 ')).toBe('2027-05-12T10:00')
  })

  it('reads a day, a month and an hour of one digit', () => {
    expect(read('5.1.2027 9:05')).toBe('2027-01-05T09:05')
    expect(read('05.01.2027 09:05')).toBe('2027-01-05T09:05')
  })

  it("keeps a time the browser's zone skips: the wall time is the convention's, not the browser's", () => {
    const zone = process.env.TZ
    process.env.TZ = 'Europe/Warsaw'
    try {
      expect(read('29.03.2026 02:30')).toBe('2026-03-29T02:30')
    } finally {
      process.env.TZ = zone
    }
  })

  it('refuses a date that does not exist and a time past the day', () => {
    expect(read('31.02.2027 10:00')).toBeNull()
    expect(read('12.13.2027 10:00')).toBeNull()
    expect(read('12.05.2027 24:00')).toBeNull()
    expect(read('12.05.2027 10:60')).toBeNull()
  })

  it('refuses a date without its time, an order of day and month it cannot tell, and an instant', () => {
    expect(read('12.05.2027')).toBeNull()
    expect(read('05/12/2027 10:00')).toBeNull()
    expect(read('2027-05-12T10:00Z')).toBeNull()
    expect(read('2027-05-12T10:00+02:00')).toBeNull()
    expect(read('12.05.27 10:00')).toBeNull()
    expect(read('12.05.2027 10:5')).toBeNull()
    expect(read('tomorrow')).toBeNull()
    expect(read('')).toBeNull()
  })
})

describe('readWallTime of a date', () => {
  const read = (text: string) => readWallTime(text, 'date')

  it('reads a day in either language and pasted from a native field', () => {
    expect(read('12.05.2027')).toBe('2027-05-12')
    expect(read('5.1.2027')).toBe('2027-01-05')
    expect(read(' 2027-05-12 ')).toBe('2027-05-12')
  })

  it('refuses a day that does not exist and a day with a time', () => {
    expect(read('29.02.2027')).toBeNull()
    expect(read('12.05.2027 10:00')).toBeNull()
    expect(read('')).toBeNull()
  })
})
