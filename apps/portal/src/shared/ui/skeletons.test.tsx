import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { TextSkeleton } from './loading'
import { Page } from './page'
import { SKELETON_CLASSES } from './skeleton'
import { FormSkeleton, LinkSkeleton, PageSkeleton, PlateActionSkeleton } from './skeletons'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const render = (ui: ReactElement) => renderWithProviders(ui)

describe('PlateActionSkeleton', () => {
  it('draws the plate’s button as a hidden block of its height, in the plate’s ink', () => {
    const { container } = render(<PlateActionSkeleton />)

    const block = container.querySelector('[data-slot=skeleton-action]')!
    expect(block.className).toContain('h-11')
    expect(block.className).toContain('bg-plate-foreground/15')
    expect(block.closest('[aria-hidden=true]')).not.toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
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

  it('spaces its fields as the forms of the portal do: gap-4, no width cap of its own', () => {
    const { container } = render(<FormSkeleton />)
    const classes = container.querySelector('[data-slot=skeleton-form]')?.className ?? ''
    expect(classes).toContain('flex-col')
    expect(classes).toContain('gap-4')
    expect(classes).not.toContain('gap-5')
    expect(classes).not.toContain('max-w-')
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

  it('stands in the frame of Page: the same plate, folder row, heading column and body', () => {
    const frame = (root: HTMLElement) =>
      [
        '[data-slot=page]',
        '[data-slot=folder]',
        '[data-slot=folder] > div',
        '[data-slot=folder] > div > div',
        '[data-width]',
        '[data-width]',
      ].map((selector) => root.querySelector(selector)!.className)
    const page = frame(
      render(
        <Page title="Your orders" width="wide">
          <p>Content</p>
        </Page>,
      ).container,
    )
    cleanup()
    const skeleton = frame(
      render(
        <PageSkeleton title="Your orders" width="wide">
          <p>Content</p>
        </PageSkeleton>,
      ).container,
    )
    expect(skeleton).toEqual(page)
  })

  it('draws a known lead as Page draws it: real text on the plate, outside the status', () => {
    const lead = (root: HTMLElement) => root.querySelector('[data-slot=folder] p')!
    const page = lead(
      render(
        <Page title="Your orders" lead="Everything you bought.">
          <p>Content</p>
        </Page>,
      ).container,
    )
    const pageClass = page.className
    cleanup()
    const { container } = render(
      <PageSkeleton title="Your orders" lead="Everything you bought.">
        <TextSkeleton />
      </PageSkeleton>,
    )

    const drawn = screen.getByText('Everything you bought.')
    expect(drawn).toBe(lead(container))
    expect(drawn.className).toBe(pageClass)
    expect(drawn.closest('[role=status],[aria-hidden=true]')).toBeNull()
    expect(drawn.compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    )
  })

  it('draws a lead that comes with the data as a block in the line Page draws the lead in', () => {
    const lead = (root: HTMLElement) => root.querySelector('[data-slot=folder] p')
    const pageClass = lead(
      render(
        <Page title="Order 1" lead="Convention A 2027">
          <p>Content</p>
        </Page>,
      ).container,
    )?.className
    cleanup()
    const { container } = render(
      <PageSkeleton title="Order 1" lead>
        <TextSkeleton />
      </PageSkeleton>,
    )

    const line = lead(container)
    expect(line?.className).toBe(pageClass)
    // The lead's block is hidden inside its line: no role reaches it.
    const block = line?.querySelector('[data-slot=skeleton-blocks]')
    expect(block?.tagName).toBe('SPAN')
    expect(block?.querySelector('[data-slot=skeleton-lead]')?.tagName).toBe('SPAN')
    expect(line?.textContent).toBe('')
  })

  it('stands the actions, the aside and the tabs where Page stands them', () => {
    const parts = (root: HTMLElement) => {
      const column = root.querySelector('[data-slot=folder] > div > div')!
      const aside = root.querySelector('[data-slot=folder] > div')!.lastElementChild!
      const tabs = root.querySelector('header')!.lastElementChild!
      return [column.lastElementChild!.className, aside.className, tabs.className]
    }
    const page = parts(
      render(
        <Page
          title="Convention A 2027"
          actions={<span>Act</span>}
          aside={<p>Aside</p>}
          asideOnPhones
          tabs={<p>Tabs</p>}
        >
          <p>Content</p>
        </Page>,
      ).container,
    )
    cleanup()
    const { container } = render(
      <PageSkeleton
        actions={<span>Act</span>}
        aside={<p>Aside</p>}
        asideOnPhones
        tabs={<p>Tabs</p>}
      >
        <TextSkeleton />
      </PageSkeleton>,
    )
    expect(parts(container)).toEqual(page)
    expect(screen.getByText('Aside')).toBeTruthy()
    expect(screen.getByText('Tabs')).toBeTruthy()
    expect(screen.getByText('Act')).toBeTruthy()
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

  // What a page knows before its data is drawn for real (docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md).
  it('draws a way back the page knows for real, where the page draws it', () => {
    const { container } = renderWithProviders(
      <PageSkeleton back={<a href="/account/orders">Your orders</a>}>
        <TextSkeleton />
      </PageSkeleton>,
    )
    const back = screen.getByRole('link', { name: 'Your orders' })
    expect(back.closest('[aria-hidden=true]')).toBeNull()
    expect(back.parentElement?.tagName).toBe('P')
    expect(container.querySelector('[data-slot=skeleton-back]')).toBeNull()
    const heading = container.querySelector('[data-slot=skeleton-heading]')!
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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

describe('LinkSkeleton', () => {
  // The link waits as a first wait only well after the waits of the tests before have ended.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 10_000)
  })
  afterEach(() => vi.useRealTimers())

  it('stands silent in the header, with no status of its own', () => {
    const { container } = render(<LinkSkeleton />)
    expect(screen.queryByRole('status')).toBeNull()
    expect(container.querySelectorAll('[data-slot=skeleton-link]')).toHaveLength(1)
  })

  it('waits like the other blocks: it fades in after the delay instead of flashing', () => {
    const { container } = render(<LinkSkeleton />)
    const blocks = container
      .querySelector('[data-slot=skeleton-link]')
      ?.closest('[data-slot=skeleton-blocks]')
    expect(blocks?.getAttribute('aria-hidden')).toBe('true')
    expect(blocks?.className).toContain('delay-200')
    expect(blocks?.className).toContain('fade-in')
    // A link stands in a line of the header: its blocks are no block of their own.
    expect(blocks?.tagName).toBe('SPAN')
  })

  it('looks as a Skeleton does: it pulses, stops for reduced motion and is hidden', () => {
    const { container } = render(<LinkSkeleton />)
    const link = container.querySelector('[data-slot=skeleton-link]')
    expect(link?.closest('[aria-hidden=true]')).not.toBeNull()
    for (const name of SKELETON_CLASSES.split(' ')) expect(link?.classList).toContain(name)
    expect(link?.className).toContain('h-6 w-16')
  })

  it('stands as a span inside its line, as a block inside a span must', () => {
    const { container } = render(<LinkSkeleton />)
    const link = container.querySelector('[data-slot=skeleton-link]')
    expect(link?.tagName).toBe('SPAN')
    expect(link?.parentElement?.tagName).toBe('SPAN')
    expect(link?.className).toContain('inline-block')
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
      <PageSkeleton
        key="e"
        lead
        width="wide"
        aside={<TextSkeleton />}
        asideOnPhones
        tabs={<TextSkeleton lines={1} />}
      />,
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
