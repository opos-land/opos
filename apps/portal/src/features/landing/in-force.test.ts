import { setupI18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import { formatInForceFrom } from './in-force'

describe('formatInForceFrom', () => {
  it('writes the day in full in the reader’s language', () => {
    expect(formatInForceFrom(setupI18n({ locale: 'en', messages: { en: {} } }), '2026-12-21')).toBe(
      'December 21, 2026',
    )
    expect(formatInForceFrom(setupI18n({ locale: 'pl', messages: { pl: {} } }), '2026-12-21')).toBe(
      '21 grudnia 2026',
    )
  })

  it('keeps the day at either end of a year, whatever the time zone of the browser', () => {
    const i18n = setupI18n({ locale: 'en', messages: { en: {} } })

    expect(formatInForceFrom(i18n, '2027-01-01')).toBe('January 1, 2027')
    expect(formatInForceFrom(i18n, '2026-12-31')).toBe('December 31, 2026')
  })
})
