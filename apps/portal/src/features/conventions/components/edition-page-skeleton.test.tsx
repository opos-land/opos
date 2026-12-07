import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { type ReactElement } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { EditionKeyDates, keyDateRowClass, keyDatesCardClass } from './edition-key-dates'
import { EditionPageSkeleton, partTabsClass } from './edition-page-skeleton'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (ui: ReactElement = <EditionPageSkeleton />) =>
  render(<I18nProvider i18n={i18n}>{ui}</I18nProvider>)

describe('EditionPageSkeleton', () => {
  it('waits in one status, with the key dates under their real title on phones too', () => {
    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    const keyDates = screen.getByRole('heading', { level: 2, name: 'Key dates' })
    expect(keyDates.closest('[role=status],[aria-hidden=true]')).toBeNull()
    // Beside the heading on a wide screen and under it on a phone, as the page keeps its card.
    const aside = keyDates.closest('[data-slot=folder] > div > *')
    expect(aside?.className).toContain('basis-full')
    expect(aside?.className).not.toContain('hidden')
  })

  it('pictures the parts of the folder the page draws: the way back, the name, the lead and the action', () => {
    const { container } = view()

    // The parts that come with the data are hidden blocks: no role reaches them.
    const column = container.querySelector('[data-slot=folder] > div > div')!
    expect(column.querySelector('[data-slot=skeleton-back]')).not.toBeNull()
    expect(column.querySelector('[data-slot=skeleton-heading]')).not.toBeNull()
    expect(column.querySelector('p [data-slot=skeleton-lead]')).not.toBeNull()
    // The real lead wraps to a second line on a phone, so the picture has one there too.
    const lines = column.querySelectorAll('p [data-slot=skeleton-lead]')
    expect(lines).toHaveLength(2)
    expect(lines[0]!.className).not.toContain('sm:hidden')
    expect(lines[1]!.className).toContain('sm:hidden')
    expect(column.lastElementChild?.querySelector('[data-slot=skeleton-action]')).not.toBeNull()
  })

  it('pictures the key dates in the rows of the card the page draws', () => {
    const { container } = view()

    // The dates come with the data: rows of hidden blocks, which no role reaches.
    const card = screen.getByRole('heading', { level: 2, name: 'Key dates' }).nextElementSibling!
    for (const name of keyDatesCardClass.split(' ')) expect(card.classList).toContain(name)
    const rows = container.querySelectorAll('[data-slot=skeleton-key-date]')
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.className).toBe(keyDateRowClass)

    cleanup()
    view(
      <EditionKeyDates
        startsAt="2027-06-01T08:00:00.000Z"
        endsAt="2027-06-03T18:00:00.000Z"
        merchPreorderDeadline={null}
        timeZone="Europe/Warsaw"
      />,
    )
    const loaded = screen.getByRole('heading', { level: 2, name: 'Key dates' }).nextElementSibling!
    for (const name of keyDatesCardClass.split(' ')) expect(loaded.classList).toContain(name)
    expect(loaded.querySelector('dl > div')?.className).toBe(keyDateRowClass)
  })

  it('pictures the tabs under the folder as a row of pills', () => {
    const { container } = view()

    // The tabs name the parts the data brings: a row of hidden blocks, which no role reaches.
    const row = container.querySelector('[data-slot=skeleton-tabs]')
    expect(container.querySelector('header')?.lastElementChild?.contains(row)).toBe(true)
    expect(row?.className).toBe(partTabsClass)
    expect(row?.querySelectorAll('[data-slot=skeleton]').length).toBeGreaterThan(1)
  })

  it('draws no block wider than a phone', () => {
    const { container } = view()

    // The lead's second line is among the blocks it checks.
    expect(container.querySelectorAll('[data-slot=skeleton-lead]')).toHaveLength(2)
    // A fixed width above w-72 (18rem) would run past a 360 px window, unless it gives way.
    const tooWide = /^w-(7[6-9]|[89]\d|\d{3,})$|^w-\[/
    for (const element of container.querySelectorAll('*')) {
      const classes = (element.getAttribute('class') ?? '').split(/\s+/)
      const widths = classes.map((token) => token.slice(token.lastIndexOf(':') + 1))
      if (widths.some((token) => tooWide.test(token))) expect(classes).toContain('max-w-full')
    }
  })
})
