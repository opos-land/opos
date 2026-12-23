import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { Blocks, TextSkeleton } from './loading'
import { FRAME_CLASSES, FRAME_HEADER_CLASSES, FRAME_TABS_CLASSES } from './page'
import {
  ChartSkeleton,
  FormSkeleton,
  FrameBodySkeleton,
  NavigationSkeleton,
  PageSkeleton,
  ShellSkeleton,
  TableSkeleton,
  TilesSkeleton,
} from './skeletons'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const render = (ui: ReactElement) => renderWithProviders(ui)

describe('TableSkeleton', () => {
  it('draws a table of the asked columns and rows', () => {
    const { container } = render(<TableSkeleton columns={4} rows={2} />)
    expect(container.querySelectorAll('thead th')).toHaveLength(4)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(container.querySelectorAll('tbody tr:first-child td')).toHaveLength(4)
  })
})

describe('TilesSkeleton', () => {
  it('draws the asked number of tiles', () => {
    const { container } = render(<TilesSkeleton count={4} />)
    expect(container.querySelector('[data-slot=skeleton-tiles]')?.children).toHaveLength(4)
  })
})

describe('ChartSkeleton', () => {
  it('draws one block in the place of a chart', () => {
    const { container } = render(<ChartSkeleton />)
    expect(container.querySelectorAll('[data-slot=skeleton-chart]')).toHaveLength(1)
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

  it('spaces and caps its fields as the forms of the admin do: gap-4, max-w-lg', () => {
    const { container } = render(<FormSkeleton />)
    const classes = container.querySelector('[data-slot=skeleton-form]')?.className ?? ''
    expect(classes).toContain('flex-col')
    expect(classes).toContain('gap-4')
    expect(classes).toContain('max-w-lg')
    expect(classes).not.toContain('gap-6')
  })
})

describe('PageSkeleton', () => {
  it('keeps a known page title a real heading outside the status and the hidden blocks', () => {
    render(
      <PageSkeleton title="Conventions">
        <TableSkeleton columns={2} />
      </PageSkeleton>,
    )
    const heading = screen.getByRole('heading', { level: 1, name: 'Conventions' })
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

  it('draws a known description for real under the known title, outside the hidden blocks', () => {
    render(
      <PageSkeleton title="Log" description="Every action, newest first.">
        <TableSkeleton columns={2} />
      </PageSkeleton>,
    )
    const description = screen.getByText('Every action, newest first.')
    expect(description.closest('header')).toBe(
      screen.getByRole('heading', { level: 1, name: 'Log' }).closest('header'),
    )
    expect(description.closest('[role=status],[aria-hidden=true]')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('draws a description that comes with the data as a block under the known title', () => {
    render(
      <PageSkeleton title="Profile report" description>
        <TextSkeleton />
      </PageSkeleton>,
    )
    const header = screen
      .getByRole('heading', { level: 1, name: 'Profile report' })
      .closest('header')
    // The description's line is a hidden block: no role reaches it.
    const line = header?.nextElementSibling
    expect(line?.getAttribute('data-slot')).toBe('skeleton-blocks')
    expect(line?.querySelectorAll('[data-slot=skeleton]')).toHaveLength(1)
  })

  it('draws a description that comes with the data as a block under the heading’s block', () => {
    const { container } = render(
      <PageSkeleton description>
        <TextSkeleton />
      </PageSkeleton>,
    )
    // The heading and its description are hidden blocks: no role reaches them.
    const heading = container.querySelector('[data-slot=skeleton-heading]')
    expect(heading?.nextElementSibling?.getAttribute('data-slot')).toBe('skeleton')
  })
})

describe('NavigationSkeleton', () => {
  it('draws the tabs and the line they stand on, as the real navigation does', () => {
    const { container } = render(<NavigationSkeleton />)
    const row = container.querySelector('[data-slot=skeleton-navigation]')
    expect(row?.children).toHaveLength(7)
    expect(row?.lastElementChild?.className).toContain('grow')
    expect(row?.lastElementChild?.className).toContain('border-b')
  })
})

// Whether a wait fades its blocks in depends on the waits before it, not on the shape.
const withoutFade = (html: string) =>
  html.replace(
    / ?(animate-in|fade-in|fill-mode-backwards|delay-200|duration-300|motion-reduce:duration-0)/g,
    '',
  )

describe('FrameBodySkeleton', () => {
  it('holds the heading and the text in one padded block under the navigation', () => {
    const { container } = render(<FrameBodySkeleton />)
    const text = container.querySelector('[data-slot=skeleton-text]')
    const block = text?.closest('div.py-6')
    expect(block).not.toBeNull()
    expect(block?.previousElementSibling).toBe(
      container.querySelector('[data-slot=skeleton-navigation]'),
    )
    expect(block?.querySelectorAll('[data-slot=skeleton]').length).toBeGreaterThan(1)
  })
})

describe('ShellSkeleton', () => {
  it('draws under its header the very lower half the gate draws, so a hand-over moves nothing', () => {
    const shell = render(<ShellSkeleton />)
    const header = shell.container.querySelector('[data-slot=skeleton-account]')?.parentElement
    const lowerHalf = [...(header?.parentElement?.children ?? [])]
      .filter((child) => child !== header)
      .map((child) => withoutFade(child.outerHTML))
      .join('')
    shell.unmount()
    const body = render(
      <Blocks>
        <FrameBodySkeleton />
      </Blocks>,
    )
    expect(withoutFade(body.container.firstElementChild?.innerHTML ?? '')).toBe(lowerHalf)
  })

  it('stands in the frame the real one stands in, its tab row scrolling inside itself', () => {
    const { container } = render(<ShellSkeleton />)
    const row = container.querySelector('[data-slot=skeleton-navigation]')
    expect(row?.className.split(' ')).toEqual(expect.arrayContaining(FRAME_TABS_CLASSES.split(' ')))
    expect(row?.className).toContain('overflow-x-auto')
    const frame = row?.parentElement
    expect(frame?.className.split(' ')).toEqual(expect.arrayContaining(FRAME_CLASSES.split(' ')))
    expect(frame?.firstElementChild?.className.split(' ')).toEqual(
      expect.arrayContaining(FRAME_HEADER_CLASSES.split(' ')),
    )
  })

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
