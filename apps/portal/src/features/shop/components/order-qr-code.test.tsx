import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { OrderQrCode } from './order-qr-code'

const api = vi.hoisted(() => ({ draw: vi.fn() }))

vi.mock('qrcode', () => ({ toDataURL: api.draw }))

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('the QR code of an order', () => {
  // The picture is drawn in the browser a moment after the page: its place is kept meanwhile, so
  // nothing under it moves when it comes.
  it('keeps the place of its picture until the picture is drawn', async () => {
    let drawn: (url: string) => void = () => {}
    api.draw.mockReturnValue(new Promise<string>((resolve) => (drawn = resolve)))
    const { container } = renderWithProviders(<OrderQrCode numbers={['PAD2222222']} code={CODE} />)

    const place = container.querySelector('[data-slot=qr-place]')
    expect(place?.className).toContain('size-60')
    expect(place?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('img')).toBeNull()

    drawn('data:image/png;base64,QRCODE')
    const picture = await screen.findByRole('img', { name: 'QR code of the order PAD2222222' })
    expect(picture.getAttribute('width')).toBe('240')
    expect(container.querySelector('[data-slot=qr-place]')).toBeNull()
  })

  it('names every order a shared code carries, in a caption', async () => {
    api.draw.mockResolvedValue('data:image/png;base64,QRCODE')
    renderWithProviders(
      <OrderQrCode numbers={['MQRE222222', 'PAD2222222']} code={CODE} captioned />,
    )

    const figure = await screen.findByRole('figure', {
      name: 'QR code of the orders MQRE222222 and PAD2222222',
    })
    expect(figure).toBeDefined()
    expect(screen.getByText(CODE)).toBeDefined()
  })
})
