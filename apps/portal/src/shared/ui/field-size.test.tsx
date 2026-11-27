import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Input } from './input'
import { NativeSelect, NativeSelectOption } from './native-select'

afterEach(cleanup)

// The portal is laid out for a phone first: a field is a 44 px target, as tall as a button, and
// its text is large enough that a phone does not zoom into it.
describe('a field of the portal', () => {
  it("is as tall as a phone's target", () => {
    render(
      <>
        <Input aria-label="Email" />
        <NativeSelect aria-label="Size">
          <NativeSelectOption value="m">M</NativeSelectOption>
        </NativeSelect>
      </>,
    )

    for (const field of [screen.getByLabelText('Email'), screen.getByLabelText('Size')]) {
      expect(field.className).toMatch(/(^|\s)h-11(\s|$)/)
      expect(field.className).toMatch(/(^|\s)text-base(\s|$)/)
      expect(field.className).not.toMatch(/md:text-sm/)
    }
  })
})
