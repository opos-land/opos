import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { ImagePicker } from './image-picker'

afterEach(cleanup)

describe('the image picker', () => {
  // Numbers go through Intl.NumberFormat (docs/ARCHITECTURE.md, Localization).
  it("says its limit as the reader's language writes a number", () => {
    i18n.loadAndActivate({ locale: 'pl', messages: {} })

    renderWithProviders(
      <ImagePicker
        label="Logo"
        submitLabel="Set"
        pending={false}
        limit={2.5 * 1024 * 1024}
        onSubmit={() => Promise.resolve()}
      />,
    )

    expect(screen.getByText(/up to 2,5 MB/)).toBeDefined()
  })
})
