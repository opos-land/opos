import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { FormattedText } from './formatted-text'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (text: string, inline = false) =>
  renderWithProviders(
    <div data-testid="text">
      <FormattedText text={text} inline={inline} />
    </div>,
  ).getByTestId('text')

const paragraphs = (root: HTMLElement) =>
  within(root)
    .getAllByRole('paragraph')
    .map((paragraph) => paragraph.textContent)

describe('FormattedText', () => {
  it('stands in paragraphs split at empty lines, its other line breaks kept', () => {
    const root = view('First line\nsecond line.\n\n \nNext paragraph.')

    expect(paragraphs(root)).toEqual(['First line\nsecond line.', 'Next paragraph.'])
    expect(within(root).getAllByRole('paragraph')[0]!.querySelector('br')).not.toBeNull()
  })

  it('writes bold and italics between asterisks', () => {
    const root = view('A **cotton** shirt, *printed* here.')

    expect(within(root).getByRole('strong').textContent).toBe('cotton')
    expect(within(root).getByRole('emphasis').textContent).toBe('printed')
    expect(paragraphs(root)).toEqual(['A cotton shirt, printed here.'])
  })

  it('makes a list of the lines that start with a dash or a number', () => {
    view('Sizes:\n\n- S\n- M\n\n1. Pay\n2. Collect')

    const [bullets, numbers] = screen.getAllByRole('list')
    expect(bullets!.tagName).toBe('UL')
    expect(numbers!.tagName).toBe('OL')
    expect(numbers!.hasAttribute('start')).toBe(false)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'S',
      'M',
      'Pay',
      'Collect',
    ])
  })

  it('numbers a list from the number its first line has', () => {
    view('3. Collect the badge\n4. Enter the hall')

    expect(screen.getByRole('list').getAttribute('start')).toBe('3')
  })

  it('links an address written out or in brackets, in a new tab', () => {
    view('See https://convention.test/rules. Or [the map](https://map.test/a), then.')

    const plain = screen.getByRole('link', { name: 'https://convention.test/rules' })
    expect(plain.getAttribute('href')).toBe('https://convention.test/rules')
    expect(plain.getAttribute('target')).toBe('_blank')
    expect(plain.getAttribute('rel')).toBe('noreferrer')
    expect(screen.getByRole('link', { name: 'the map' }).getAttribute('href')).toBe(
      'https://map.test/a',
    )
  })

  it('links an address from its www, and a mail address, written out', () => {
    view('See www.convention.test or write to ada@convention.test.')

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      'http://www.convention.test',
      'mailto:ada@convention.test',
    ])
  })

  it('leaves the punctuation after an address out of it, and a scheme alone unlinked', () => {
    view('Read https://convention.test/rules! Then https://convention.test/map, or https:// alone.')

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      'https://convention.test/rules',
      'https://convention.test/map',
    ])
  })

  it('keeps the parentheses an address holds, and leaves out the one around it', () => {
    view('(at https://wiki.test/Hall_(east))')

    expect(screen.getByRole('link').getAttribute('href')).toBe('https://wiki.test/Hall_(east)')
  })

  it('links nothing but http, https and mail', () => {
    const root = view('[run](javascript:alert(1)) [file](ftp://files.test/a) [me](mailto:a@b.test)')

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      'mailto:a@b.test',
    ])
    expect(root.textContent).toBe('run file me')
  })

  it('reads no HTML, shows it as typed, shows no picture and keeps a heading as plain text', () => {
    const root = view(
      '# Title\n\n<b>raw</b> <img src="https://x.test/a.png" onerror="alert(1)">\n\n![picture](https://x.test/b.png)',
    )

    expect(root.querySelector('h1, b, img, script')).toBeNull()
    expect(root.textContent).toContain('Title')
    expect(root.textContent).toContain('<b>raw</b> <img src="https://x.test/a.png"')
  })

  // A tag alone on a line opens a block of HTML that runs to the next empty line.
  it('keeps the lines under a tag that stands alone on a line, each on its own', () => {
    const root = view(
      'Collecting:\n\n<Name of the convention>\nTake the shirt at the desk.\nShow the QR code.',
    )

    expect(paragraphs(root)).toEqual([
      'Collecting:',
      '<Name of the convention>\nTake the shirt at the desk.\nShow the QR code.',
    ])
    expect(within(root).getAllByRole('paragraph')[1]!.querySelectorAll('br')).toHaveLength(2)
  })

  it('numbers a list inline from its first number, each list from its own', () => {
    const root = view('3. Collect\n4. Enter\n\nThen:\n\n1. Sit', true)

    const [first, second] = within(root).getAllByRole('list')
    expect(first!.style.counterReset).toBe('list-item 2')
    expect(second!.style.counterReset).toBe('list-item 0')
  })

  it('keeps the items of a list inline out of the count of the list around it', () => {
    const root = view('1. First\n   - Inner\n2. Second', true)

    const [outer, inner] = within(root).getAllByRole('list')
    expect(within(outer!).getAllByRole('list')).toEqual([inner])
    // A bullet is an item to the browser too: its list counts its own.
    expect(inner!.style.counterReset).toBe('list-item 0')
  })

  it('holds no block element inline, for a text that stands in a label', () => {
    const root = view('First **one**.\n\nSecond:\n\n- a\n- b', true)

    expect(root.querySelector('p, ul, ol, li, div')).toBeNull()
    // The list is still read as one.
    const list = within(root).getByRole('list')
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['a', 'b'])
    expect(within(root).getByRole('strong').textContent).toBe('one')
    expect(root.textContent.replace(/\s+/g, ' ').trim()).toBe('First one. Second: a b')
  })
})
