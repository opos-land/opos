import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { Dialog, DialogContent, DialogTitle } from './dialog'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('DialogContent', () => {
  it('stays inside the window and scrolls what it holds beyond it', () => {
    renderWithProviders(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Privacy settings</DialogTitle>
        </DialogContent>
      </Dialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Privacy settings' })
    expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]')
    expect(dialog.className).toContain('overflow-y-auto')
  })
})
