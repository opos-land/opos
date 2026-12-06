import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { Blocks, TextSkeleton } from './loading'
import { FRAME_BAR_CLASSES, FRAME_BODY_CLASSES } from './page'
import { FormSkeleton, MenuSkeleton, PageSkeleton, ShellSkeleton, TableSkeleton } from './skeletons'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const render = (ui: ReactElement) => renderPlain(<I18nProvider i18n={i18n}>{ui}</I18nProvider>)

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

  it('spaces and caps its fields as the forms of the panel do: gap-4, max-w-lg', () => {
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
      <PageSkeleton title="Discount codes">
        <TableSkeleton columns={2} />
      </PageSkeleton>,
    )
    const heading = screen.getByRole('heading', { level: 1, name: 'Discount codes' })
    expect(heading.closest('[role=status],[aria-hidden=true]')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('draws a description that comes with the data as a block under a known title', () => {
    render(
      <PageSkeleton title="Discount codes" description>
        <TableSkeleton columns={2} />
      </PageSkeleton>,
    )
    const header = screen
      .getByRole('heading', { level: 1, name: 'Discount codes' })
      .closest('header')
    // The description's line is a hidden block: no role reaches it.
    const line = header?.nextElementSibling
    expect(line?.getAttribute('data-slot')).toBe('skeleton-blocks')
    expect(line?.querySelectorAll('[data-slot=skeleton]')).toHaveLength(1)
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

describe('ShellSkeleton', () => {
  it('draws the frame with its sidebar for the gates', () => {
    const { container } = render(<ShellSkeleton />)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(container.querySelectorAll('[data-slot=skeleton-sidebar]')).toHaveLength(1)
  })

  it('draws the menu as the area frame does while its menu is worked out: five items with an icon', () => {
    const { container } = render(<ShellSkeleton />)
    expect(container.querySelectorAll('li [data-sidebar=menu-skeleton]')).toHaveLength(5)
    expect(container.querySelectorAll('[data-sidebar=menu-skeleton-icon]')).toHaveLength(5)
  })

  it('draws the menu’s label row above its items, under the switcher’s place', () => {
    const { container } = render(<ShellSkeleton />)
    const sidebar = container.querySelector('[data-slot=skeleton-sidebar]')!
    // The label row is a block in the hidden picture: no role reaches it.
    const label = sidebar.querySelector('[data-sidebar=group-label] [data-slot=skeleton]')
    expect(label).not.toBeNull()
    expect(sidebar.querySelector('[data-sidebar=header]')?.nextElementSibling).toBe(
      container.querySelector('[data-slot=skeleton-menu]'),
    )
  })
})

describe('MenuSkeleton', () => {
  it('pictures an area’s menu as it stands: a label row, then five items with an icon', () => {
    const { container } = render(
      <Blocks>
        <MenuSkeleton />
      </Blocks>,
    )
    const items = screen.getAllByRole('listitem', { hidden: true })
    expect(items).toHaveLength(5)
    for (const item of items) {
      expect(item.querySelector('[data-sidebar=menu-skeleton-icon]')).not.toBeNull()
    }
    // The label row is a block in the hidden picture: no role reaches it.
    const group = container.querySelector('[data-slot=skeleton-menu]')!
    expect(group.firstElementChild?.getAttribute('data-sidebar')).toBe('group-label')
    expect(group.firstElementChild?.querySelector('[data-slot=skeleton]')).not.toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('spaces its bar and its body as the panel’s frame does', () => {
    const { container } = render(<ShellSkeleton />)
    for (const [slot, classes] of [
      ['skeleton-bar', FRAME_BAR_CLASSES],
      ['skeleton-body', FRAME_BODY_CLASSES],
    ] as const) {
      const element = container.querySelector(`[data-slot=${slot}]`)
      for (const name of classes.split(' ')) expect(element?.classList.contains(name)).toBe(true)
    }
  })
})
