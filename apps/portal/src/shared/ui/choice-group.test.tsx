import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChoiceGroup } from './choice-group'

afterEach(cleanup)

const choices = [
  { value: 'child', title: 'Child', description: 'under 13' },
  { value: 'adult', title: 'Adult', description: '18 and over' },
] as const

describe('ChoiceGroup', () => {
  it('offers each choice as a radio button named by its title and what more it says', () => {
    const onChange = vi.fn()
    render(
      <ChoiceGroup
        legend="Age band"
        hint="On the first day."
        name="ageBand"
        value="adult"
        onChange={onChange}
        choices={choices}
      />,
    )

    const group = screen.getByRole('radiogroup', { name: 'Age band' })
    // One under another on a phone, side by side from a wider screen.
    expect(group.className).toMatch(/(^| )grid( |$)/)
    expect(group.className).toContain('sm:grid-cols-[repeat(auto-fit,minmax(10.625rem,1fr))]')
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'true'])
    const child = within(group).getByRole('radio', { name: 'Child under 13' })
    // The whole card is pressed to choose, and the pointer says so.
    expect(child.closest('label')!.className).toContain('cursor-pointer')
    // The chosen card keeps its tint under the pointer.
    expect(child.closest('label')!.className).toContain('has-data-checked:hover:bg-tint')
    expect(child.className).toContain('cursor-pointer')
    expect(child.getAttribute('aria-describedby')).toBe(
      screen.getByText('On the first day.').getAttribute('id'),
    )

    fireEvent.click(child)
    expect(onChange).toHaveBeenCalledWith('child')
  })

  it('titles each choice in the type scale’s subheading, with the step’s own weight', () => {
    render(
      <ChoiceGroup
        legend="Age band"
        name="ageBand"
        value="adult"
        onChange={vi.fn()}
        choices={choices}
      />,
    )

    const title = screen.getByText('Child')
    expect(title.className).toContain('text-subheading')
    // The field title's medium weight would win over the step's bold, through `--tw-font-weight`.
    expect(title.className).not.toContain('font-medium')
    expect(title.className).toContain('font-bold')
  })

  it('marks every choice invalid and reads the error with each one', () => {
    render(
      <ChoiceGroup
        legend="Age band"
        error="Fill in this field."
        name="ageBand"
        value={null}
        onChange={() => {}}
        choices={choices}
      />,
    )

    const error = screen.getByText('Fill in this field.')
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.getAttribute('aria-invalid')).toBe('true')
      expect(radio.getAttribute('aria-describedby')).toContain(error.getAttribute('id'))
      expect(radio.getAttribute('aria-checked')).toBe('false')
    }
  })
})
