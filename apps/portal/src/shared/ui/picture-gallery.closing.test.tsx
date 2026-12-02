import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PictureGallery } from './picture-gallery'

// A modal that, as a browser does while its exit animation runs, stays in the page once closed.
vi.mock('./dialog', () => ({
  Dialog: ({
    open,
    onOpenChange,
    children,
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
    children: ReactNode
  }) => (
    <div data-testid="modal" data-open={open}>
      <button type="button" onClick={() => onOpenChange(false)}>
        Close
      </button>
      {children}
    </div>
  ),
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('PictureGallery, closing', () => {
  it('keeps the picture shown while the modal closes, so the modal leaves whole', () => {
    render(
      <I18nProvider i18n={i18n}>
        <PictureGallery
          name="T-shirt"
          pictures={[1, 2].map((n) => ({
            small: `https://api.test/${n}/small`,
            large: `https://api.test/${n}/large`,
            width: 600,
            height: 600,
          }))}
        />
      </I18nProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge the picture of T-shirt, 2 of 2' }))
    expect(screen.getByTestId('modal').getAttribute('data-open')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.getByTestId('modal').getAttribute('data-open')).toBe('false')
    expect(screen.getByRole('img', { name: 'T-shirt, 2 of 2' }).getAttribute('src')).toBe(
      'https://api.test/2/large',
    )
    expect(screen.getByText('2 of 2')).toBeDefined()
  })
})
