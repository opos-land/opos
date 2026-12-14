import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { OptionPills } from './option-pills'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (props: { value?: string | null; error?: string; long?: string } = {}) => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  renderWithProviders(
    <OptionPills
      legend="Size"
      value={props.value ?? null}
      error={props.error}
      onChange={onChange}
      choices={[
        { value: 's', label: 'S' },
        { value: 'm', label: 'M' },
        { value: 'xl', label: 'XL', unavailable: true },
        ...(props.long ? [{ value: 'long', label: props.long }] : []),
      ]}
    />,
  )
  return { onChange, user, group: within(screen.getByRole('radiogroup', { name: 'Size' })) }
}

describe('OptionPills', () => {
  it('offers each choice as a radio button named by its label, the chosen one checked', async () => {
    const { onChange, user, group } = view({ value: 'm' })

    expect(group.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['S', 'M', 'XL'])
    expect(group.getByRole('radio', { name: 'M' }).getAttribute('aria-checked')).toBe('true')
    expect(group.getByRole('radio', { name: 'S' }).getAttribute('aria-checked')).toBe('false')

    await user.click(group.getByRole('radio', { name: 'S' }))
    expect(onChange).toHaveBeenCalledWith('s')
  })

  it('keeps an unavailable choice in its place, says so and takes no press', async () => {
    const { onChange, user, group } = view()

    const xl = group.getByRole('radio', { name: 'XL (unavailable)' })
    expect(xl.getAttribute('aria-disabled')).toBe('true')
    await user.click(xl)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('marks every choice invalid with the error, which each one reads', () => {
    const { group } = view({ error: 'Choose one.' })

    const radios = group.getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('aria-invalid'))).toEqual([
      'true',
      'true',
      'true',
    ])
    expect(group.getAllByRole('radio', { description: 'Choose one.' })).toEqual(radios)
    // The form's own alert announces a failure: the error is not one more.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // A value is the organizers' text, up to 50 characters: a pill as wide as the screen.
  it('lets a long label wrap inside its pill rather than push the page sideways', () => {
    const { group } = view({ long: 'Oversized, washed black, with the convention’s back print' })

    const pill = group.getByRole('radio', { name: /Oversized/ })
    expect(pill.className).toMatch(/whitespace-normal/)
    expect(pill.className).toMatch(/max-w-full/)
  })
})
