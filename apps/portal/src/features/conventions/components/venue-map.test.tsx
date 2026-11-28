import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { VenueMap } from './venue-map'

// MapLibre draws with WebGL on a real screen: here the map is what the section hands it.
vi.mock('./maplibre-map', () => ({
  default: ({
    pins,
    close,
    locale,
    words,
  }: {
    pins: { key: string; lat: number; lng: number; title: string; note: string; popup: ReactNode }[]
    close?: boolean
    locale: string
    words: { map: string; unsupported: string }
  }) => (
    <div
      data-title={words.map}
      data-testid="map"
      data-close={close}
      data-locale={locale}
      data-unsupported={words.unsupported}
    >
      {pins.map((pin) => (
        <div key={pin.key} data-testid="pin" data-at={`${pin.lat},${pin.lng}`}>
          <span>{[pin.title, pin.note].filter(Boolean).join(', ')}</span>
          <div data-testid="popup">{pin.popup}</div>
        </div>
      ))}
    </div>
  ),
}))

const view = (venue: { name: string | null; address: string | null; city: string | null }) =>
  render(
    <I18nProvider i18n={i18n}>
      <VenueMap lat={50.05} lng={19.95} {...venue} />
    </I18nProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('VenueMap', () => {
  it('draws the venue close up, as one pin named with the place and its city, its address in the popup', async () => {
    view({ name: 'Congress Hall', address: '1 Main St', city: 'Kraków' })

    const map = await screen.findByTestId('map')
    expect(map.getAttribute('data-close')).toBe('true')
    expect(map.getAttribute('data-locale')).toBe('en')
    // The map names itself to a screen reader in the page's language.
    expect(map.getAttribute('data-title')).toBe('Map of the venue')
    const pins = screen.getAllByTestId('pin')
    expect(pins).toHaveLength(1)
    expect(pins[0]!.getAttribute('data-at')).toBe('50.05,19.95')
    expect(screen.getByText('Congress Hall, Kraków')).toBeDefined()
    expect(screen.getByTestId('popup').textContent).toBe('Congress Hall1 Main StKraków')
  })

  it('names the pin with the city alone for a venue with no name', async () => {
    view({ name: null, address: null, city: 'Kraków' })

    await screen.findByTestId('map')
    expect(screen.getByTestId('pin').firstElementChild!.textContent).toBe('Kraków')
  })

  it('says what stands in for a map a browser cannot draw', async () => {
    view({ name: 'Congress Hall', address: null, city: 'Kraków' })

    expect((await screen.findByTestId('map')).getAttribute('data-unsupported')).toBe(
      'This browser cannot draw the map. The address is beside it.',
    )
  })
})
