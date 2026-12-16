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

  // Red asks for attention: a quiet outline opens the modal of an action that cannot be undone,
  // and only the modal's button that acts is filled with it.
  it('fills only the destructive variant with the colour, and outlines the quiet one', () => {
    render(
      <>
        <Button variant="destructive">Delete</Button>
        <Button variant="destructive-outline">Remove</Button>
      </>,
    )

    const classes = (name: string) => screen.getByRole('button', { name }).className.split(/\s+/)
    expect(classes('Delete')).toEqual(
      expect.arrayContaining(['bg-destructive', 'text-destructive-foreground']),
    )
    expect(classes('Remove')).toEqual(
      expect.arrayContaining(['border-destructive', 'text-destructive']),
    )
    expect(classes('Remove')).not.toContain('bg-destructive')
    // The base's transparent border would hide the outline.
    expect(classes('Remove')).not.toContain('border-transparent')
  })
})
