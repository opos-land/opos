import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PointMap } from './point-map'

// MapLibre draws with WebGL on a real screen: here the map is where it stands.
vi.mock('./maplibre-point-map', () => ({
  default: ({ words }: { words: { map: string } }) => <div data-testid="map">{words.map}</div>,
}))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('PointMap', () => {
  it('grows with its column up to 800 pixels, and no wider', async () => {
    render(
      <I18nProvider i18n={i18n}>
        <PointMap marks={[]} start={null} />
      </I18nProvider>,
    )

    const map = await screen.findByTestId('map')
    expect(map.parentElement!.className).toContain('w-full')
    expect(map.parentElement!.className).toContain('max-w-200')
  })
})
