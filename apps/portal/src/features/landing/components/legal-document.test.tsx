import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { fillDocument, LegalDocument } from './legal-document'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const TEXT = [
  '# Regulamin',
  '',
  '## Kto prowadzi OPOS',
  '',
  'OPOS prowadzi {{business}}. Napisz na {{contactEmail}}.',
  '',
  '- pierwszy punkt;',
  '- drugi punkt.',
  '',
  'Opisuje to [polityka prywatności](/privacy) i [UODO](https://uodo.gov.pl).',
].join('\n')

const VALUES = { business: 'Firma', contactEmail: 'contact@example.test' }

describe('fillDocument', () => {
  it('puts each value in place of its name', () => {
    expect(fillDocument('{{a}} i {{b}}, znowu {{a}}', { a: 'x', b: 'y' })).toBe('x i y, znowu x')
  })

  it('refuses a name it has no value for, so that no placeholder reaches a reader', () => {
    expect(() => fillDocument('Od {{inForceFrom}}.', { a: 'x' })).toThrow('inForceFrom')
  })
})

describe('LegalDocument', () => {
  const render = () => renderWithProviders(<LegalDocument text={TEXT} values={VALUES} />)

  it('heads the document with its own title under the page, and its parts one level lower', () => {
    render()

    expect(screen.getByRole('heading', { level: 2, name: 'Regulamin' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Kto prowadzi OPOS' })).toBeTruthy()
  })

  it('stands as one region in Polish, named by its title', () => {
    render()

    const region = screen.getByRole('region', { name: 'Regulamin' })
    expect(region.getAttribute('lang')).toBe('pl')
    expect(
      within(region).getByText('OPOS prowadzi Firma. Napisz na contact@example.test.'),
    ).toBeTruthy()
  })

  it('keeps its lists', () => {
    render()

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'pierwszy punkt;',
      'drugi punkt.',
    ])
  })

  it('keeps bold and numbered points, and the text of any other markup, never dropping it', () => {
    renderWithProviders(
      <LegalDocument
        text={'# Regulamin\n\n1. **Ważne** zdanie.\n2. Drugie.\n\n### Ustęp\n\n> Cytat.'}
        values={{}}
      />,
    )

    expect(screen.getByText('Ważne').tagName).toBe('STRONG')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Ważne zdanie.',
      'Drugie.',
    ])
    const region = screen.getByRole('region', { name: 'Regulamin' })
    expect(region.textContent).toContain('Ustęp')
    expect(region.textContent).toContain('Cytat.')
  })

  it('opens another host and an email address as outside links, never as a page of the portal', () => {
    renderWithProviders(
      <LegalDocument
        text={'# Regulamin\n\n[obcy](//evil.example/x) i [poczta](mailto:a@example.test)'}
        values={{}}
      />,
    )

    expect(screen.getByRole('link', { name: 'obcy' }).getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('link', { name: 'poczta' }).getAttribute('href')).toBe(
      'mailto:a@example.test',
    )
  })

  it('opens a page of the portal in place and another site in a new tab', () => {
    render()

    expect(screen.getByRole('link', { name: 'polityka prywatności' }).getAttribute('href')).toBe(
      '/privacy',
    )
    expect(
      screen.getByRole('link', { name: 'polityka prywatności' }).getAttribute('target'),
    ).toBeNull()
    const outside = screen.getByRole('link', { name: 'UODO' })
    expect(outside.getAttribute('href')).toBe('https://uodo.gov.pl')
    expect(outside.getAttribute('target')).toBe('_blank')
    expect(outside.getAttribute('rel')).toBe('noreferrer')
  })
})
