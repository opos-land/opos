import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render as renderPlain, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ReactElement, useEffect } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Blocks, Loading, TextSkeleton } from './loading'
import { Skeleton } from './skeleton'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

// Every test starts far later than the one before, so that none follows the previous wait.
const start = Date.now()
let n = 0
beforeEach(() => {
  n += 1
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(start + 10_000 * n)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// The whole appearance of the blocks of a first wait: a fade in after 200 ms, held back until then;
// under reduced motion the same wait, then no fade.
const APPEARANCE =
  'animate-in fade-in fill-mode-backwards delay-200 duration-300 motion-reduce:duration-0'

const withI18n = (ui: ReactElement) => <I18nProvider i18n={i18n}>{ui}</I18nProvider>
const render = (ui: ReactElement) => {
  const result = renderPlain(withI18n(ui))
  return {
    ...result,
    rerender: (next: ReactElement) => result.rerender(withI18n(next)),
  }
}
const blocks = (container: HTMLElement) => container.querySelector('[data-slot=skeleton-blocks]')

describe('Loading', () => {
  it('announces one status with the loading message', () => {
    render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    const [status, ...more] = screen.getAllByRole('status')
    expect(more).toHaveLength(0)
    expect(status?.getAttribute('aria-busy')).toBe('true')
    expect(status?.textContent).toBe('Loading…')
  })

  it('announces nothing while inactive, and lets an active one inside announce itself', () => {
    const { rerender } = render(
      <Loading active={false}>
        <p>Content</p>
      </Loading>,
    )
    expect(screen.queryByRole('status')).toBeNull()

    rerender(
      <Loading active={false}>
        <Loading>
          <TextSkeleton />
        </Loading>
      </Loading>,
    )
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('keeps its children mounted when it stops waiting', async () => {
    const user = userEvent.setup()
    const mounts = vi.fn<() => void>()
    function Probe() {
      useEffect(() => {
        mounts()
      }, [])
      return <input aria-label="Typed" />
    }
    const tree = (active: boolean) => (
      <Loading active={active}>
        <Probe />
      </Loading>
    )
    const { rerender } = render(tree(true))
    await user.type(screen.getByLabelText('Typed'), 'kept')

    rerender(tree(false))

    expect(screen.queryByRole('status')).toBeNull()
    expect(mounts).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText<HTMLInputElement>('Typed').value).toBe('kept')
  })

  it('nests without a second status', () => {
    render(
      <Loading>
        <Loading>
          <TextSkeleton />
        </Loading>
      </Loading>,
    )
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })
})

describe('Blocks', () => {
  it('hides its blocks from assistive technology', () => {
    const { container } = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(container)?.getAttribute('aria-hidden')).toBe('true')
  })

  // A box that scrolls, such as a table's, would otherwise be a Tab stop that reads nothing.
  it('takes no focus: its blocks are inert, inline ones too', () => {
    const { container } = render(
      <Loading>
        <TextSkeleton />
        <p>
          <Blocks inline>
            <span>Block</span>
          </Blocks>
        </p>
      </Loading>,
    )
    const all = container.querySelectorAll('[data-slot=skeleton-blocks]')
    expect(all).toHaveLength(2)
    for (const element of all) expect(element.hasAttribute('inert')).toBe(true)
  })

  it('fades the blocks of a first wait in after a delay, and holds them back until then', () => {
    const { container } = render(
      <Loading>
        <Blocks>
          <p>Block</p>
        </Blocks>
      </Loading>,
    )
    expect(blocks(container)?.className).toBe(APPEARANCE)
  })

  it('stands as a span inside a line when asked inline, hidden and appearing as ever', () => {
    const { container } = render(
      <Loading>
        <p>
          <Blocks inline>
            <span>Block</span>
          </Blocks>
        </p>
      </Loading>,
    )
    const inline = blocks(container)
    expect(inline?.tagName).toBe('SPAN')
    expect(inline?.getAttribute('aria-hidden')).toBe('true')
    expect(inline?.className).toBe(APPEARANCE)
  })

  it('keeps the delay for reduced motion and drops only the fade', () => {
    const { container } = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    const classes = blocks(container)?.className.split(' ')
    expect(classes).toContain('motion-reduce:duration-0')
    expect(classes).toContain('delay-200')
    expect(classes).toContain('fill-mode-backwards')
    expect(classes).not.toContain('motion-reduce:animate-none')
  })

  it('keeps the class a caller adds beside the appearance', () => {
    const { container } = render(
      <Loading>
        <Blocks className="mb-6">
          <p>Block</p>
        </Blocks>
      </Loading>,
    )
    expect(blocks(container)?.className).toBe(`${APPEARANCE} mb-6`)
  })

  it('shows the blocks of a wait that replaces another at once, with no appearance at all', () => {
    const { container, rerender } = render(
      <Loading key="a">
        <TextSkeleton />
      </Loading>,
    )
    rerender(
      <Loading key="b">
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(container)?.className).toBe('')
  })

  it('shows the blocks of a wait within 300 ms of another at once, and late after that', () => {
    const first = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    first.unmount()
    vi.setSystemTime(Date.now() + 299)
    const soon = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(soon.container)?.className).toBe('')
    soon.unmount()
    vi.setSystemTime(Date.now() + 301)
    const later = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(later.container)?.className).toBe(APPEARANCE)
  })

  it('delays the blocks outside any wait when nothing else waits', () => {
    const { container } = render(
      <Blocks>
        <p>Block</p>
      </Blocks>,
    )
    expect(blocks(container)?.className).toBe(APPEARANCE)
  })

  it('shows the blocks outside any wait at once while a wait shows, or a moment after one ended', () => {
    const wait = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    const beside = render(
      <Blocks>
        <p>Block</p>
      </Blocks>,
    )
    expect(blocks(beside.container)?.className).toBe('')
    beside.unmount()
    wait.unmount()
    vi.setSystemTime(Date.now() + 299)
    const after = render(
      <Blocks>
        <p>Block</p>
      </Blocks>,
    )
    expect(blocks(after.container)?.className).toBe('')
  })

  it('keeps the decision the blocks outside any wait took when they mounted', () => {
    const lone = render(
      <Blocks>
        <p>Block</p>
      </Blocks>,
    )
    render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    lone.rerender(
      <Blocks>
        <p>Block</p>
      </Blocks>,
    )
    expect(blocks(lone.container)?.className).toBe(APPEARANCE)
  })
})

describe('TextSkeleton', () => {
  it('draws the asked lines, the last of them shorter', () => {
    const { container } = render(<TextSkeleton lines={4} />)
    const lines = container.querySelectorAll('[data-slot=skeleton-text] > *')
    expect(lines).toHaveLength(4)
    expect(lines[3]?.className).toContain('w-2/3')
    expect(lines[0]?.className).toContain('w-full')
  })
})

describe('Skeleton', () => {
  it('stops the pulse for reduced motion', () => {
    const { container } = render(<Skeleton />)
    expect(container.firstElementChild?.className).toContain('motion-reduce:animate-none')
  })
})
