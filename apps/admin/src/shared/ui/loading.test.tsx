import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, fireEvent, render as renderPlain, screen } from '@testing-library/react'
import { type ReactElement, useEffect } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FormSkeleton,
  Loading,
  NavigationSkeleton,
  PageSkeleton,
  ShellSkeleton,
  TableSkeleton,
  TextSkeleton,
} from './loading'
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
        <TableSkeleton columns={3} />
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
          <TableSkeleton columns={2} />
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

describe('TableSkeleton', () => {
  it('draws a table of the asked columns and rows', () => {
    const { container } = render(<TableSkeleton columns={4} rows={2} />)
    expect(container.querySelectorAll('thead th')).toHaveLength(4)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(container.querySelectorAll('tbody tr:first-child td')).toHaveLength(4)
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
})

describe('PageSkeleton', () => {
  it('keeps a known page title a real heading outside the status and the hidden blocks', () => {
    render(
      <PageSkeleton title="Discount codes">
        <TableSkeleton columns={2} />
      </PageSkeleton>,
    )
    const heading = screen.getByRole('heading', { level: 1, name: 'Discount codes' })
    expect(heading.closest('[role=status],[aria-hidden=true]')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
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

describe('NavigationSkeleton', () => {
  it('draws the tabs and the line they stand on, as the real navigation does', () => {
    const { container } = render(<NavigationSkeleton />)
    const row = container.querySelector('[data-slot=skeleton-navigation]')
    expect(row?.children).toHaveLength(6)
    expect(row?.lastElementChild?.className).toContain('grow')
    expect(row?.lastElementChild?.className).toContain('border-b')
  })
})

describe('ShellSkeleton', () => {
  it('draws the frame with its navigation for the gates', () => {
    const { container } = render(<ShellSkeleton />)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(container.querySelectorAll('[data-slot=skeleton-navigation]')).toHaveLength(1)
  })

  it('gives the header the height of its sign-out button, so that nothing shifts', () => {
    const { container } = render(<ShellSkeleton />)
    const account = container.querySelector('[data-slot=skeleton-account]')
    expect(account?.className).toContain('h-8.5')
  })
})

describe('Skeleton', () => {
  it('stops the pulse for reduced motion', () => {
    const { container } = render(<Skeleton />)
    expect(container.firstElementChild?.className).toContain('motion-reduce:animate-none')
  })
})
