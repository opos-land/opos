import { describe, expect, it } from 'vitest'
import { formatInForceFrom } from './in-force'

describe('formatInForceFrom', () => {
  it('writes the day in full in the language asked for', () => {
    expect(formatInForceFrom('en', '2026-12-21')).toBe('December 21, 2026')
    expect(formatInForceFrom('pl', '2026-12-21')).toBe('21 grudnia 2026')
  })

  it('keeps the day at either end of a year, whatever the time zone of the browser', () => {
    expect(formatInForceFrom('en', '2027-01-01')).toBe('January 1, 2027')
    expect(formatInForceFrom('en', '2026-12-31')).toBe('December 31, 2026')
  })
})
