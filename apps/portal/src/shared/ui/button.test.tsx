import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button } from './button'

afterEach(cleanup)

describe('Button', () => {
  // The screens rely on it: an action inside a form never submits the form.
  it('is a plain button unless told otherwise', () => {
    render(<Button>Save</Button>)

    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('type')).toBe('button')
  })

  // The portal is laid out for a phone first: a control is a 44 px target unless it asks to be
  // smaller.
  it("is as tall as a phone's target", () => {
    render(
      <>
        <Button>Save</Button>
        <Button size="icon" aria-label="Theme" />
      </>,
    )

    expect(screen.getByRole('button', { name: 'Save' }).className).toMatch(/(^|\s)h-11(\s|$)/)
    expect(screen.getByRole('button', { name: 'Theme' }).className).toMatch(/(^|\s)size-11(\s|$)/)
  })
})
