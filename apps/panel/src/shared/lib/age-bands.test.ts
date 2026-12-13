import { describe, expect, it } from 'vitest'
import { bandRules, existingBands, offeredBands } from './age-bands'

// Which age bands an edition offers (docs/specs/0026-age-band-messages-and-blocks.md, A1, A4,
// A5 and A10): the ticket type form, a new ticket type and the manual order read them alike.

const unset = { blocked: false, message: null }
const settings = { child: unset, teen: unset, adult: unset, senior: unset }
const ages = { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null }

describe('the age bands an edition offers', () => {
  it('are the three bands while the edition sets no senior age, and the four with one', () => {
    const three = bandRules({ ageBands: null, ageBandSettings: settings })
    const four = bandRules({ ageBands: { ...ages, seniorFromAge: 65 }, ageBandSettings: settings })

    expect(existingBands(three)).toEqual(['child', 'teen', 'adult'])
    expect(offeredBands(three)).toEqual(['child', 'teen', 'adult'])
    expect(existingBands(four)).toEqual(['child', 'teen', 'adult', 'senior'])
    expect(offeredBands(four)).toEqual(['child', 'teen', 'adult', 'senior'])
  })

  it('leave out a blocked band, which still exists', () => {
    const rules = bandRules({
      ageBands: ages,
      ageBandSettings: { ...settings, child: { blocked: true, message: 'Free.' } },
    })

    expect(rules.blocked).toEqual(['child'])
    expect(existingBands(rules)).toEqual(['child', 'teen', 'adult'])
    expect(offeredBands(rules)).toEqual(['teen', 'adult'])
  })

  it('narrow the bands given, in their order', () => {
    const rules = bandRules({
      ageBands: ages,
      ageBandSettings: { ...settings, teen: { blocked: true, message: 'No.' } },
    })

    expect(offeredBands(rules, ['senior', 'adult', 'teen', 'child'])).toEqual(['adult', 'child'])
  })

  it('block nothing and have no senior band while the shop is not read', () => {
    expect(bandRules(undefined)).toEqual({ senior: false, blocked: [] })
  })
})
