import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Point } from '@opos/contract'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PointMap } from './point-map'

// MapLibre draws with WebGL on a real screen: here the map is a button that is pressed at one
// point while it picks one, and says whether it does.
vi.mock('./maplibre-point-map', () => ({
  default: ({ onPick, onCancel }: { onPick?: (point: Point) => void; onCancel?: () => void }) => (
    <div data-testid="map" data-picking={onPick ? 'yes' : 'no'}>
      <button type="button" onClick={() => onPick?.({ latitude: 50.05, longitude: 19.95 })}>
        Press the map
      </button>
      <button type="button" onClick={() => onCancel?.()}>
        Press Escape
      </button>
    </div>
  ),
}))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (props: Partial<Parameters<typeof PointMap>[0]> = {}) =>
  render(
    <I18nProvider i18n={i18n}>
      <PointMap marks={[]} start={null} {...props} />
    </I18nProvider>,
  )

// docs/specs/0021-edition-map.md, V3: a press on the map changes nothing until the org asks to.
describe('PointMap', () => {
  it('grows with its column up to 800 pixels, and no wider', async () => {
    view()

    const map = await screen.findByTestId('map')
    expect(map.parentElement!.className).toContain('w-full')
    expect(map.parentElement!.className).toContain('max-w-200')
  })

  it('picks a point only after its button is pressed, once, then stops', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    view({ onPick, subject: 'venue', pointed: true })

    const map = await screen.findByTestId('map')
    expect(map.dataset.picking).toBe('no')
    await user.click(screen.getByRole('button', { name: 'Press the map' }))
    expect(onPick).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Change the venue’s point' }))
    expect(map.dataset.picking).toBe('yes')
    expect(screen.getByRole('status').textContent).toBe(
      'Press the map where the point stands, or move the map with the arrow keys and press Enter to set its centre. Escape cancels.',
    )
    await user.click(screen.getByRole('button', { name: 'Press the map' }))

    expect(onPick).toHaveBeenCalledWith({ latitude: 50.05, longitude: 19.95 })
    expect(map.dataset.picking).toBe('no')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers to set a point where there is none, and is cancelled by its button or Escape', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    view({ onPick, subject: 'venue', pointed: false })

    const map = await screen.findByTestId('map')
    await user.click(screen.getByRole('button', { name: 'Set the venue’s point' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(map.dataset.picking).toBe('no')
    await user.click(screen.getByRole('button', { name: 'Set the venue’s point' }))
    await user.click(screen.getByRole('button', { name: 'Press Escape' }))
    expect(map.dataset.picking).toBe('no')
    expect(onPick).not.toHaveBeenCalled()
  })

  it("names an entry's point without the venue", async () => {
    view({ onPick: vi.fn(), subject: 'entry', pointed: false })
    expect(await screen.findByRole('button', { name: 'Set the point' })).toBeDefined()
    cleanup()

    view({ onPick: vi.fn(), subject: 'entry', pointed: true })
    expect(await screen.findByRole('button', { name: 'Change the point' })).toBeDefined()
  })

  it('offers nothing to a member who reads the map alone', async () => {
    view()

    await screen.findByTestId('map')
    expect(screen.queryByRole('button', { name: /point/ })).toBeNull()
  })
})
