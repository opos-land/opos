import { i18n } from '@lingui/core'
import { QueryClient } from '@tanstack/react-query'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { PREFETCH_DELAY, PrefetchLink } from './prefetch-link'

const client = new QueryClient()
const prefetch = vi.fn()

const view = () =>
  renderWithProviders(
    <PrefetchLink to="/conventions/a/2027" prefetch={prefetch}>
      Convention A 2027
    </PrefetchLink>,
    { client },
  )

const link = () => screen.getByRole('link', { name: 'Convention A 2027' })

/** The browser's wish to save data, as `navigator.connection` says it. */
const saveData = (on: boolean) =>
  Object.defineProperty(navigator, 'connection', { value: { saveData: on }, configurable: true })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.useFakeTimers()
  prefetch.mockReset()
  saveData(false)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('PrefetchLink', () => {
  it('is a link to its page', () => {
    view()

    expect(link().getAttribute('href')).toBe('/conventions/a/2027')
  })

  it('asks ahead for what its page reads once the pointer rests on it', () => {
    view()

    fireEvent.pointerEnter(link())
    vi.advanceTimersByTime(PREFETCH_DELAY - 1)
    expect(prefetch).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(prefetch).toHaveBeenCalledExactlyOnceWith(client)
  })

  it('asks nothing of a pointer that only passes over it', () => {
    view()

    fireEvent.pointerEnter(link())
    fireEvent.pointerLeave(link())
    vi.advanceTimersByTime(PREFETCH_DELAY * 2)
    expect(prefetch).not.toHaveBeenCalled()
  })

  it('asks at once when the keyboard reaches it or a finger touches it', () => {
    view()

    fireEvent.focus(link())
    expect(prefetch).toHaveBeenCalledTimes(1)
    fireEvent.touchStart(link())
    expect(prefetch).toHaveBeenCalledTimes(2)
  })

  it('asks nothing ahead while the browser saves data', () => {
    saveData(true)
    view()

    fireEvent.focus(link())
    fireEvent.pointerEnter(link())
    vi.advanceTimersByTime(PREFETCH_DELAY)
    expect(prefetch).not.toHaveBeenCalled()
  })

  it('asks nothing after it is gone', () => {
    const { unmount } = view()

    fireEvent.pointerEnter(link())
    unmount()
    vi.advanceTimersByTime(PREFETCH_DELAY)
    expect(prefetch).not.toHaveBeenCalled()
  })
})
