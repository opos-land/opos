import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, fireEvent, render as renderPlain, screen } from '@testing-library/react'
import { type ReactElement, useEffect } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FormSkeleton, LinkSkeleton, Loading, PageSkeleton, TextSkeleton } from './loading'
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

  it('keeps its children mounted when it stops waiting', () => {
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
    fireEvent.change(screen.getByLabelText('Typed'), { target: { value: 'kept' } })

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

  it('hides its blocks from assistive technology', () => {
    const { container } = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(container)?.getAttribute('aria-hidden')).toBe('true')
  })

  it('shows the blocks of a first wait late', () => {
    const { container } = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(container)?.className).toContain('delay-200')
  })

  it('shows the blocks of a wait that replaces another at once', () => {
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
    expect(blocks(container)?.className).not.toContain('delay-200')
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
    expect(blocks(soon.container)?.className).not.toContain('delay-200')
    soon.unmount()
    vi.setSystemTime(Date.now() + 301)
    const later = render(
      <Loading>
        <TextSkeleton />
      </Loading>,
    )
    expect(blocks(later.container)?.className).toContain('delay-200')
  })
})

describe('FormSkeleton', () => {
  it('draws a form of the asked fields, with its button unless left out', () => {
    const { container, unmount } = render(<FormSkeleton fields={3} />)
    expect(container.querySelectorAll('[data-slot=skeleton-field]')).toHaveLength(3)
    expect(container.querySelectorAll('[data-slot=skeleton-action]')).toHaveLength(1)
    unmount()
    const bare = render(<FormSkeleton fields={3} action={false} />)
    expect(bare.container.querySelectorAll('[data-slot=skeleton-action]')).toHaveLength(0)
  })

  it('spaces its fields as the portal`s FieldGroup does', () => {
    const { container } = render(<FormSkeleton />)
    expect(container.querySelector('[data-slot=skeleton-form]')?.className).toContain('gap-5')
  })
})

describe('PageSkeleton', () => {
  it('keeps a known page title a real heading outside the status and the hidden blocks', () => {
    render(
      <PageSkeleton title="Your orders">
        <TextSkeleton />
      </PageSkeleton>,
    )
    const heading = screen.getByRole('heading', { level: 1, name: 'Your orders' })
    expect(heading.closest('[role=status],[aria-hidden=true]')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('draws the folder plate of Page, and its content in the column of the asked width', () => {
    const { container } = render(
      <PageSkeleton title="Your orders" width="wide">
        <TextSkeleton />
      </PageSkeleton>,
    )
    expect(container.querySelector('[data-slot=folder]')).not.toBeNull()
    expect(
      container.querySelector('[data-width=wide]')?.querySelector('[data-slot=skeleton-text]'),
    ).not.toBeNull()
    expect(container.querySelector('[data-slot=skeleton-back]')).not.toBeNull()
  })

  it('leaves the way back out for a page that has none', () => {
    const { container } = render(
      <PageSkeleton title="Your orders" back={false}>
        <TextSkeleton />
      </PageSkeleton>,
    )
    expect(container.querySelector('[data-slot=skeleton-back]')).toBeNull()
    expect(container.querySelector('[data-slot=folder]')).not.toBeNull()
  })

  it('pulses its way back and heading blocks, which stop for reduced motion, on the plate', () => {
    const { container } = render(<PageSkeleton />)
    for (const slot of ['skeleton-back', 'skeleton-heading']) {
      const classes = container.querySelector(`[data-slot=${slot}]`)?.className ?? ''
      expect(classes).toContain('animate-pulse')
      expect(classes).toContain('motion-reduce:animate-none')
      expect(classes).toContain('bg-plate-foreground/15')
      expect(classes).not.toContain('bg-muted')
    }
  })

  it('draws a heading block when the page title comes with the data', () => {
    const { container } = render(
      <PageSkeleton>
        <TextSkeleton />
      </PageSkeleton>,
    )
    expect(screen.queryByRole('heading')).toBeNull()
    expect(container.querySelectorAll('[data-slot=skeleton-heading]')).toHaveLength(1)
  })
})

describe('Skeleton', () => {
  it('stops the pulse for reduced motion', () => {
    const { container } = render(<Skeleton />)
    expect(container.firstElementChild?.className).toContain('motion-reduce:animate-none')
  })
})

describe('LinkSkeleton', () => {
  it('stands silent in the header, with no status of its own', () => {
    const { container } = render(<LinkSkeleton />)
    expect(screen.queryByRole('status')).toBeNull()
    expect(container.querySelectorAll('[data-slot=skeleton-link]')).toHaveLength(1)
  })

  it('is a Skeleton: it pulses, stops for reduced motion and is hidden', () => {
    const { container } = render(<LinkSkeleton />)
    const link = container.querySelector('[data-slot=skeleton-link]')
    expect(link?.getAttribute('aria-hidden')).toBe('true')
    expect(link?.className).toContain('animate-pulse')
    expect(link?.className).toContain('motion-reduce:animate-none')
    expect(link?.className).toContain('h-6 w-16')
  })
})

describe('the portal skeletons on a phone', () => {
  // A fixed width above w-72 (18rem) would run past a 360 px window, unless it gives way.
  const tooWide = /^w-(7[6-9]|[89]\d|\d{3,})$|^w-\[/

  it('draw no block wider than a phone', () => {
    const shapes = [
      <FormSkeleton key="form" />,
      <FormSkeleton key="bare" fields={1} action={false} />,
      <TextSkeleton key="text" />,
      <LinkSkeleton key="link" />,
      <PageSkeleton key="a">
        <TextSkeleton />
      </PageSkeleton>,
      <PageSkeleton key="b" title="Your orders" width="wide">
        <FormSkeleton />
      </PageSkeleton>,
      <PageSkeleton key="c" width="wide" />,
      <PageSkeleton key="d" title="Your orders" />,
    ]
    for (const shape of shapes) {
      const { container, unmount } = render(shape)
      const elements = [...container.querySelectorAll('*')]
      expect(elements.length).toBeGreaterThan(0)
      for (const element of elements) {
        const classes = (element.getAttribute('class') ?? '').split(/\s+/)
        // A token's variant prefix (md:w-96) is dropped; max-w- and min-w- are not widths.
        const widths = classes.map((token) => token.slice(token.lastIndexOf(':') + 1))
        if (widths.some((token) => tooWide.test(token))) expect(classes).toContain('max-w-full')
      }
      unmount()
    }
  })
})
