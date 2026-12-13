import { describe, expect, it } from 'vitest'
import { type AgeBandSettings } from '@opos/contract'
import { ageBandSettingsBody, ageBandsBody, shownBands } from './age-bands'

describe('the ages that divide the age bands', () => {
  it('are two whole numbers, the second above the first', () => {
    expect(ageBandsBody('13', ' 18 ')).toEqual({
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null },
    })
  })

  // docs/specs/0026-age-band-messages-and-blocks.md, A1: a third age above the adult age, or none.
  it('may add a senior age above the adult age', () => {
    expect(ageBandsBody('13', '18', '65')).toEqual({
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
    })
    expect(ageBandsBody('13', '65', '65')).toBeNull()
  })

  it('are refused with a senior age that is no whole number', () => {
    expect(ageBandsBody('13', '18', '6.5')).toBeNull()
    expect(ageBandsBody('13', '18', '151')).toBeNull()
  })

  it('leave no senior age with no ages', () => {
    expect(ageBandsBody('', '', '65')).toEqual({ ageBands: null })
  })

  it('are none while both fields are empty', () => {
    expect(ageBandsBody('', ' ')).toEqual({ ageBands: null })
  })

  it.each([
    ['one age without the other', '13', ''],
    ['the other age without the one', '', '18'],
    ['an adult no older than a teen', '18', '18'],
    ['a teen from birth', '0', '18'],
    ['an age that is no whole number', '12.5', '18'],
    ['an age past any person', '13', '151'],
    ['words', 'thirteen', 'eighteen'],
  ])('are refused as %s', (_, teen, adult) => {
    expect(ageBandsBody(teen, adult)).toBeNull()
  })
})

const none = { blocked: false, message: null }
const held: AgeBandSettings = {
  child: { blocked: true, message: 'No tickets for children.' },
  teen: none,
  adult: none,
  senior: none,
}
const drafts = {
  child: { blocked: true, message: 'No tickets for children.' },
  teen: { blocked: false, message: '' },
  adult: { blocked: false, message: '' },
  senior: { blocked: false, message: '' },
}

describe('the bands whose settings the page shows', () => {
  // As in the shop, a child, a teen and an adult exist before any age divides them: a band
  // blocked before the ages were cleared can still be unblocked.
  it('are the three bands before the ages are entered', () => {
    expect(shownBands('', '', '')).toEqual(['child', 'teen', 'adult'])
    expect(shownBands('', '18', '')).toEqual(['child', 'teen', 'adult'])
    expect(shownBands('13', '18', '')).toEqual(['child', 'teen', 'adult'])
  })

  it('add the senior band with its age, which is saved only with the two ages', () => {
    expect(shownBands('13', '18', '65')).toEqual(['child', 'teen', 'adult', 'senior'])
    expect(shownBands('', '', '65')).toEqual(['child', 'teen', 'adult'])
    expect(shownBands('13', ' ', '65')).toEqual(['child', 'teen', 'adult'])
  })
})

describe("the settings of the age bands' messages and blocks", () => {
  it('send only the bands that changed, as the API keeps the others', () => {
    expect(ageBandSettingsBody(held, drafts, ['child', 'teen', 'adult'])).toEqual({
      body: {},
      invalid: [],
    })
    expect(
      ageBandSettingsBody(
        held,
        { ...drafts, teen: { blocked: false, message: ' Bring consent. ' } },
        ['child', 'teen', 'adult'],
      ),
    ).toEqual({ body: { teen: { blocked: false, message: 'Bring consent.' } }, invalid: [] })
  })

  it('clear a band by sending it unblocked with no message', () => {
    expect(
      ageBandSettingsBody(held, { ...drafts, child: { blocked: false, message: '  ' } }, ['child']),
    ).toEqual({ body: { child: { blocked: false, message: null } }, invalid: [] })
  })

  it('refuse a blocked band with no message', () => {
    expect(
      ageBandSettingsBody(held, { ...drafts, adult: { blocked: true, message: ' ' } }, ['adult']),
    ).toEqual({ body: {}, invalid: ['adult'] })
  })

  it('leave a band the page does not show as it is', () => {
    expect(
      ageBandSettingsBody(held, { ...drafts, senior: { blocked: true, message: 'x' } }, ['child']),
    ).toEqual({ body: {}, invalid: [] })
  })
})
