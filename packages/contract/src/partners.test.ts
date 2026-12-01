import { describe, expect, it } from 'vitest'
import { errorCodes } from './errors'
import { FILE_TYPES } from './files'
import { contract } from './index'
import {
  createPartnerSchema,
  createPartnerSectionSchema,
  MAX_PARTNER_LOGO_SIZE,
  PARTNER_LOGO_TYPES,
  PARTNER_LOGO_VARIANTS,
  PARTNER_SIZES,
  partnersContract,
  updatePartnerSchema,
  updatePartnerSectionSchema,
} from './partners'

// An edition's partners (docs/specs/0018-edition-partners.md).

const partner = { sectionId: 'section', name: 'Dragon Press' }

describe('a section of partners', () => {
  it('is named in a line of 1 to 80 characters', () => {
    expect(createPartnerSectionSchema.parse({ name: '  Sponsors ' })).toEqual({ name: 'Sponsors' })
    for (const name of ['  ', 's'.repeat(81), 'Spon‮sors']) {
      expect(createPartnerSectionSchema.safeParse({ name }).success).toBe(false)
    }
  })

  it('is renamed or moved to a place counted from 1, and nothing else', () => {
    expect(updatePartnerSectionSchema.parse({ position: 2 })).toEqual({ position: 2 })
    expect(updatePartnerSectionSchema.safeParse({ position: 0 }).success).toBe(false)
    expect(updatePartnerSectionSchema.safeParse({ hidden: true }).success).toBe(false)
  })
})

describe('a partner', () => {
  it('is large, medium or small, the largest first', () => {
    expect([...PARTNER_SIZES]).toEqual(['large', 'medium', 'small'])
    expect(createPartnerSchema.safeParse({ ...partner, size: 'huge' }).success).toBe(false)
  })

  it('links a web address of up to 2000 characters, and nothing else', () => {
    expect(createPartnerSchema.parse({ ...partner, url: 'https://press.example' }).url).toBe(
      'https://press.example',
    )
    expect(createPartnerSchema.parse({ ...partner, url: null }).url).toBeNull()
    for (const url of [
      'javascript:alert(1)',
      'ftp://press.example',
      'press.example',
      `https://${'u'.repeat(1993)}`,
    ]) {
      expect(createPartnerSchema.safeParse({ ...partner, url }).success).toBe(false)
    }
  })

  it('has a description of one line up to 300 characters, trimmed', () => {
    expect(createPartnerSchema.parse({ ...partner, description: ' Thanks. ' }).description).toBe(
      'Thanks.',
    )
    for (const description of ['   ', 'd'.repeat(301), 'Two\nlines']) {
      expect(createPartnerSchema.safeParse({ ...partner, description }).success).toBe(false)
    }
  })

  it('is changed field by field, and takes no field it does not have', () => {
    expect(updatePartnerSchema.parse({ hidden: true, position: 1 })).toEqual({
      hidden: true,
      position: 1,
    })
    expect(updatePartnerSchema.safeParse({ logo: null }).success).toBe(false)
  })
})

describe("a partner's logo", () => {
  it('is taken as the convention logo is, and served in a size of each partner', () => {
    expect([...PARTNER_LOGO_TYPES].sort()).toEqual(['image/jpeg', 'image/png', 'image/webp'])
    for (const type of PARTNER_LOGO_TYPES) expect(FILE_TYPES).toContain(type)
    expect(MAX_PARTNER_LOGO_SIZE).toBe(2 * 1024 * 1024)
    expect([...PARTNER_LOGO_VARIANTS]).toEqual([...PARTNER_SIZES])
  })

  it('is taken by the one route marked as taking a file', () => {
    const takesFile = Object.entries(partnersContract.partners)
      .filter(([, route]) => route['~orpc'].meta.takesFile)
      .map(([name]) => name)

    expect(takesFile).toEqual(['putLogo'])
  })
})

describe('the contract', () => {
  it('holds the routes of the partners and the codes of their limits', () => {
    expect(contract.partners).toBe(partnersContract)
    expect(errorCodes).toEqual(
      expect.arrayContaining(['partner-section.limit-reached', 'partner.limit-reached']),
    )
  })
})
