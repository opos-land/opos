import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { PictureGallery } from './picture-gallery'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const picture = (n: number) => ({
  small: `https://api.test/${n}/small`,
  large: `https://api.test/${n}/large`,
  width: 800,
  height: 600,
})

const view = (count: number) =>
  render(
    <I18nProvider i18n={i18n}>
      <PictureGallery
        name="T-shirt"
        pictures={Array.from({ length: count }, (_, n) => picture(n + 1))}
      />
    </I18nProvider>,
  )

const shown = () => within(screen.getByRole('dialog')).getByRole<HTMLImageElement>('img')

describe('PictureGallery', () => {
  it('shows each picture small, as a button that opens it large', () => {
    view(2)

    const thumbs = screen.getAllByRole('button')
    expect(thumbs.map((thumb) => thumb.getAttribute('aria-label'))).toEqual([
      'Enlarge the picture of T-shirt, 1 of 2',
      'Enlarge the picture of T-shirt, 2 of 2',
    ])
    // The button names the picture: the small one is decoration inside it.
    expect(thumbs[1]!.querySelector('img')!.getAttribute('src')).toBe('https://api.test/2/small')
    expect(thumbs[1]!.querySelector('img')!.getAttribute('alt')).toBe('')
    // The box keeps the picture's proportions, so the page does not jump as it loads.
    expect(thumbs[0]!.querySelector('img')!.getAttribute('width')).toBe('160')

    fireEvent.click(thumbs[1]!)
    const dialog = screen.getByRole('dialog', { name: 'T-shirt' })
    expect(shown().getAttribute('src')).toBe('https://api.test/2/large')
    expect(within(dialog).getByText('2 of 2')).toBeDefined()
  })

  it('goes from one picture to the next and back, round, by its buttons and its arrow keys', () => {
    view(3)
    fireEvent.click(screen.getAllByRole('button')[0]!)
    const dialog = screen.getByRole('dialog')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next picture' }))
    expect(shown().getAttribute('src')).toBe('https://api.test/2/large')
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(shown().getAttribute('src')).toBe('https://api.test/3/large')
    // After the last comes the first again.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next picture' }))
    expect(shown().getAttribute('src')).toBe('https://api.test/1/large')
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' })
    expect(shown().getAttribute('src')).toBe('https://api.test/3/large')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous picture' }))
    expect(within(dialog).getByText('2 of 3')).toBeDefined()
  })

  it('offers no way to another picture when there is one', () => {
    view(1)

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge the picture of T-shirt' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: 'Next picture' })).toBeNull()
    expect(within(dialog).queryByText(/of 1/)).toBeNull()
  })
})
