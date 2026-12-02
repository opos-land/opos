import { describe, expect, it } from 'vitest'
import { metresApart, startingPoints } from './place-view'

const venue = { shape: 'venue' as const, point: { latitude: 52.4064, longitude: 16.9252 } }
const tram = { shape: 'travel' as const, point: { latitude: 52.4072, longitude: 16.9238 } }
const entrance = { shape: 'spot' as const, point: { latitude: 52.4065, longitude: 16.9255 } }
const station = { shape: 'travel' as const, point: { latitude: 52.4022, longitude: 16.9116 } }

describe('metresApart', () => {
  it('measures the ground between two points', () => {
    expect(metresApart(venue.point, venue.point)).toBe(0)
    expect(metresApart(venue.point, station.point)).toBeGreaterThan(1000)
    expect(metresApart(venue.point, station.point)).toBeLessThan(1100)
  })
})

describe('startingPoints', () => {
  it('holds the venue and the marks a short walk from it, and leaves a far one out', () => {
    expect(startingPoints([venue, tram, station, entrance])).toEqual([
      venue.point,
      tram.point,
      entrance.point,
    ])
  })

  it('holds the venue alone when every other mark is far', () => {
    expect(startingPoints([station, venue])).toEqual([venue.point])
  })

  it('holds every mark when there is no venue to measure from', () => {
    expect(startingPoints([tram, station])).toEqual([tram.point, station.point])
  })

  it('holds nothing with no mark', () => {
    expect(startingPoints([])).toEqual([])
  })
})
