import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PlaceMap } from './place-map'

// MapLibre draws with WebGL on a real screen: here the map is what the part hands it.
vi.mock('./maplibre-place-map', () => ({
  default: ({
    marks,
    chosen,
    locale,
    words,
  }: {
    marks: { key: string; label: string }[]
    chosen: string | null
    locale: string
    words: { map: string; unsupported: string }
  }) => (
    <div
      data-testid="map"
      data-title={words.map}
      data-locale={locale}
      data-chosen={chosen ?? ''}
      data-unsupported={words.unsupported}
    >
      {marks.map((mark) => (
        <span key={mark.key}>{mark.label}</span>
      ))}
    </div>
  ),
}))

const marks = [
  {
    key: 'venue',
    point: { latitude: 50.05, longitude: 19.95 },
    shape: 'venue' as const,
    icon: null,
    label: 'Congress Hall',
  },
  {
    key: 'travel-1',
    point: { latitude: 50.06, longitude: 19.96 },
    shape: 'travel' as const,
    icon: null,
    label: 'Tram: Zabłocie',
  },
]

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/specs/0021-edition-map.md, D2-D3.
describe('PlaceMap', () => {
  it("hands the map its marks, the choice and the page's language, named for a screen reader", async () => {
    render(
      <I18nProvider i18n={i18n}>
        <PlaceMap marks={marks} chosen="travel-1" onChoose={vi.fn()} />
      </I18nProvider>,
    )

    const map = await screen.findByTestId('map')
    expect(map.dataset.title).toBe('Map of the venue and the way to it')
    expect(map.dataset.locale).toBe('en')
    expect(map.dataset.chosen).toBe('travel-1')
    expect(screen.getByText('Tram: Zabłocie')).toBeDefined()
    expect(map.dataset.unsupported).toBe(
      'This browser cannot draw the map. The address and the way there are beside it.',
    )
  })
})
