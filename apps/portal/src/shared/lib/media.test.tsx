import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWideScreen } from './media'

function Probe() {
  return <p>{useWideScreen() ? 'wide' : 'narrow'}</p>
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('useWideScreen', () => {
  it('is narrow where the browser cannot say', () => {
    render(<Probe />)

    expect(screen.getByText('narrow')).toBeDefined()
  })

  it('follows the width of the screen as it changes', () => {
    let matches = true
    const listeners = new Set<() => void>()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }))
    render(<Probe />)
    expect(screen.getByText('wide')).toBeDefined()

    act(() => {
      matches = false
      for (const listener of listeners) listener()
    })

    expect(screen.getByText('narrow')).toBeDefined()
  })
})
