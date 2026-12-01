import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ImagePicker } from './image-picker'

afterEach(cleanup)

describe('the image picker', () => {
  // Numbers go through Intl.NumberFormat (docs/ARCHITECTURE.md, Localization).
  it("says its limit as the reader's language writes a number", () => {
    i18n.loadAndActivate({ locale: 'pl', messages: {} })

    render(
      <I18nProvider i18n={i18n}>
        <ImagePicker
          label="Logo"
          submitLabel="Set"
          pending={false}
          limit={2.5 * 1024 * 1024}
          onSubmit={() => Promise.resolve()}
        />
      </I18nProvider>,
    )

    expect(screen.getByText(/up to 2,5 MB/)).toBeDefined()
  })
})
