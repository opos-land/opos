import { type Partner } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { emptyPartner, partnerBody, partnerFields, sectionBody } from './partner-form'

const partner: Partner = {
  id: 'partner-1',
  sectionId: 'sponsors',
  name: 'Dragon Press',
  size: 'large',
  url: 'https://press.example',
  description: null,
  position: 1,
  hidden: false,
  logo: null,
}

describe('the fields of a partner', () => {
  it('start medium in the section a new partner is added to, with nothing typed', () => {
    expect(emptyPartner('sponsors')).toEqual({
      sectionId: 'sponsors',
      name: '',
      size: 'medium',
      url: '',
      description: '',
    })
  })

  it('hold a saved partner as text, an empty one for what it has not', () => {
    expect(partnerFields(partner)).toEqual({
      sectionId: 'sponsors',
      name: 'Dragon Press',
      size: 'large',
      url: 'https://press.example',
      description: '',
    })
  })

  it('make a body trimmed, a field left empty sent as none', () => {
    expect(
      partnerBody({
        sectionId: 'sponsors',
        name: '  Dragon Press ',
        size: 'small',
        url: ' ',
        description: ' Board games. ',
      }),
    ).toEqual({
      body: {
        sectionId: 'sponsors',
        name: 'Dragon Press',
        size: 'small',
        url: null,
        description: 'Board games.',
      },
    })
  })

  it.each([
    ['no section', { sectionId: '' }, ['section']],
    ['no name', { name: '  ' }, ['name']],
    ['a name over 120 characters', { name: 'n'.repeat(121) }, ['name']],
    ['a link that is no web address', { url: 'press.example' }, ['url']],
    ['a link of another scheme', { url: 'javascript:alert(1)' }, ['url']],
    ['a link over 2000 characters', { url: `https://${'u'.repeat(1993)}` }, ['url']],
    ['a description over 300 characters', { description: 'd'.repeat(301) }, ['description']],
    ['a description of two lines', { description: 'One\nTwo' }, ['description']],
  ])('tell what is wrong with %s', (_, changes, problems) => {
    expect(partnerBody({ ...partnerFields(partner), ...changes })).toEqual({ problems })
  })
})

describe('the name of a section', () => {
  it('is sent trimmed, and refused blank or over 80 characters', () => {
    expect(sectionBody(' Sponsors ')).toEqual({ body: { name: 'Sponsors' } })
    expect(sectionBody('  ')).toEqual({ problems: ['name'] })
    expect(sectionBody('s'.repeat(81))).toEqual({ problems: ['name'] })
  })
})
