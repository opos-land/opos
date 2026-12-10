import { i18n } from '@lingui/core'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { DateField, DateTimeField } from './date-time-field'
import { FormField } from './form-field'

afterEach(cleanup)

const ZONE = 'Europe/Warsaw'

const inLocale = (locale: 'en' | 'pl') => {
  i18n.load(locale, {})
  i18n.activate(locale)
}

/** A field kept by its parent, as a form keeps it, which also reports every value it is told. */
function Held({
  kind,
  initial,
  told,
  disabled,
  timeZone = ZONE,
}: {
  kind: 'date' | 'date-time'
  initial: string
  told: (value: string) => void
  disabled?: boolean
  timeZone?: string
}) {
  const [value, setValue] = useState(initial)
  const change = (next: string) => {
    told(next)
    setValue(next)
  }
  const Field = kind === 'date' ? DateField : DateTimeField
  return (
    <FormField label="When">
      {(control) => (
        <Field
          {...control}
          timeZone={timeZone}
          value={value}
          onChange={change}
          disabled={disabled}
        />
      )}
    </FormField>
  )
}

const field = () => screen.getByRole('group', { name: 'When' })
const segments = () => within(field()).getAllByRole('spinbutton')
const shown = () => field().textContent?.replace(/[⁦-⁩]/g, '')
const paste = (text: string) =>
  fireEvent.paste(segments()[0]!, { clipboardData: { getData: () => text } })
// React Aria names the button by its own label and the field's.
const calendarButton = (name: RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
/** The cell of a day of the month the calendar shows, by the number written on it. */
const day = (picker: HTMLElement, n: number) =>
  within(within(picker).getByRole('grid'))
    .getAllByText(String(n))
    .find((cell) => !cell.closest('[data-outside-month]'))!

describe('DateTimeField', () => {
  it('shows its value in the order and on the clock of the interface language', () => {
    inLocale('pl')
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={() => {}} />)
    expect(shown()).toMatch(/^12\.05\.2027, 09:05/)
    cleanup()

    inLocale('en')
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T21:05" told={() => {}} />)
    expect(shown()).toMatch(/^12\/05\/2027, 21:05/)
  })

  it('tells a date and time typed into its segments as the wall time', async () => {
    inLocale('pl')
    const told = vi.fn()
    renderWithProviders(<Held kind="date-time" initial="" told={told} />)

    await userEvent.click(segments()[0]!)
    await userEvent.keyboard('120520270905')

    expect(told).toHaveBeenLastCalledWith('2027-05-12T09:05')
  })

  it('takes a date and time pasted whole, in ISO and as either language writes it', () => {
    inLocale('pl')
    const told = vi.fn()
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={told} />)

    paste('2028-03-01T18:30')
    expect(told).toHaveBeenLastCalledWith('2028-03-01T18:30')
    expect(shown()).toMatch(/^01\.03\.2028, 18:30/)

    paste('2.4.2028 7:15')
    expect(told).toHaveBeenLastCalledWith('2028-04-02T07:15')
  })

  it('stays as it was when the text pasted names no date and time', () => {
    inLocale('pl')
    const told = vi.fn()
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={told} />)

    paste('tomorrow')
    paste('12.05.2027')

    expect(told).not.toHaveBeenCalled()
    expect(shown()).toMatch(/^12\.05\.2027, 09:05/)
  })

  it('tells a field emptied of every segment as empty, and one half emptied as it was', async () => {
    inLocale('pl')
    const told = vi.fn()
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={told} />)

    // A segment cleared leaves the value whole until every segment is: React Aria's own rule.
    await userEvent.click(segments().at(-1)!)
    await userEvent.keyboard('{Backspace}{Backspace}')
    expect(told).not.toHaveBeenLastCalledWith('')

    await userEvent.keyboard('{Backspace}'.repeat(20))
    expect(told).toHaveBeenLastCalledWith('')
  })

  it("tells the field's hint with its own description", () => {
    inLocale('en')
    renderWithProviders(
      <FormField label="When" hint="In the convention's time zone.">
        {(control) => <DateTimeField {...control} timeZone={ZONE} value="" onChange={() => {}} />}
      </FormField>,
    )

    expect(field().getAttribute('aria-describedby')).toMatch(/-hint\b/)
  })

  // As React Spectrum's date picker: a time below the calendar, which stays open for it.
  it('picks a day from its calendar and a time below it, then closes on Escape', async () => {
    inLocale('en')
    const told = vi.fn()
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={told} />)

    await userEvent.click(calendarButton(/^Choose a date and time/))
    const picker = await screen.findByRole('dialog')
    await userEvent.click(day(picker, 14))
    expect(told).toHaveBeenLastCalledWith('2027-05-14T09:05')
    expect(screen.queryByRole('dialog')).not.toBeNull()

    const time = within(picker).getByRole('group', { name: 'Time' })
    await userEvent.click(within(time).getAllByRole('spinbutton')[0]!)
    await userEvent.keyboard('1830')
    expect(told).toHaveBeenLastCalledWith('2027-05-14T18:30')

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(shown()).toMatch(/^14\/05\/2027, 18:30/)
  })

  it('offers a time below the calendar only with a time to choose', async () => {
    inLocale('en')
    renderWithProviders(<Held kind="date" initial="2027-05-12" told={() => {}} />)

    await userEvent.click(calendarButton(/^Choose a date When/))
    const picker = await screen.findByRole('dialog')

    expect(within(picker).queryByRole('group', { name: 'Time' })).toBeNull()
  })

  it("names the calendar's month buttons in the panel's own messages", async () => {
    inLocale('en')
    renderWithProviders(<Held kind="date-time" initial="2027-05-12T09:05" told={() => {}} />)

    await userEvent.click(calendarButton(/^Choose a date and time/))
    const picker = await screen.findByRole('dialog')

    expect(within(picker).getByRole('button', { name: 'Previous month' })).toBeDefined()
    expect(within(picker).getByRole('button', { name: 'Next month' })).toBeDefined()
  })

  it("opens an empty field's calendar on the convention's day and marks it, not the browser's", async () => {
    const zone = process.env.TZ
    process.env.TZ = 'UTC'
    vi.useFakeTimers({ toFake: ['Date'] })
    // The last evening of May in the browser is the first of June on Kiritimati.
    vi.setSystemTime(new Date('2027-05-31T23:30:00Z'))
    try {
      inLocale('en')
      renderWithProviders(
        <Held kind="date-time" initial="" told={() => {}} timeZone="Pacific/Kiritimati" />,
      )

      await userEvent.click(calendarButton(/^Choose a date and time/))
      const picker = await screen.findByRole('dialog')

      expect(within(picker).getByRole('heading').textContent).toBe('June 2027')
      // React Aria marks the browser's today; the field marks the convention's.
      const bold = (cell: HTMLElement) => cell.className.split(' ').includes('font-bold')
      expect(bold(day(picker, 1))).toBe(true)
      expect(within(within(picker).getByRole('grid')).getAllByText('31').some(bold)).toBe(false)
    } finally {
      vi.useRealTimers()
      process.env.TZ = zone
    }
  })

  it('takes nothing while it is disabled', () => {
    inLocale('en')
    renderWithProviders(
      <Held kind="date-time" initial="2027-05-12T09:05" told={() => {}} disabled />,
    )

    for (const segment of segments()) {
      expect(segment.getAttribute('aria-disabled')).toBe('true')
    }
    expect(calendarButton(/^Choose a date and time/).disabled).toBe(true)
  })
})

describe('a date field in a disabled fieldset', () => {
  // A disabled fieldset disables the browser's own fields within it; React Aria's segments are no
  // fields of the browser, so the field follows its fieldset itself.
  it('takes nothing, as the browser field in it would', () => {
    inLocale('en')
    renderWithProviders(
      <fieldset disabled>
        <Held kind="date-time" initial="2027-05-12T09:05" told={() => {}} />
      </fieldset>,
    )

    for (const segment of segments()) {
      expect(segment.getAttribute('aria-disabled')).toBe('true')
    }
    expect(calendarButton(/^Choose a date and time/).disabled).toBe(true)
  })

  it('follows its fieldset once the form disables it', async () => {
    inLocale('en')
    const view = (disabled: boolean) => (
      <fieldset disabled={disabled}>
        <Held kind="date-time" initial="2027-05-12T09:05" told={() => {}} />
      </fieldset>
    )
    const { rerender } = renderWithProviders(view(false))
    expect(segments()[0]!.getAttribute('aria-disabled')).toBeNull()

    rerender(view(true))

    await waitFor(() => expect(segments()[0]!.getAttribute('aria-disabled')).toBe('true'))
  })
})

describe('DateField', () => {
  it('shows a day alone, takes a pasted one and a typed one', async () => {
    inLocale('pl')
    const told = vi.fn()
    renderWithProviders(<Held kind="date" initial="2027-05-12" told={told} />)
    expect(shown()).toBe('12.05.2027')

    paste('2027-06-01')
    expect(told).toHaveBeenLastCalledWith('2027-06-01')

    await userEvent.click(segments()[0]!)
    await userEvent.keyboard('03072027')
    expect(told).toHaveBeenLastCalledWith('2027-07-03')
  })

  it('picks a day from its calendar and closes', async () => {
    inLocale('en')
    const told = vi.fn()
    renderWithProviders(<Held kind="date" initial="2027-05-12" told={told} />)

    await userEvent.click(calendarButton(/^Choose a date When/))
    const picker = await screen.findByRole('dialog')
    await userEvent.click(day(picker, 20))

    expect(told).toHaveBeenLastCalledWith('2027-05-20')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
