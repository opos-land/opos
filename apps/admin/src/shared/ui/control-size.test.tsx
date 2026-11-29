import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button } from './button'
import { Input } from './input'
import { NativeSelect, NativeSelectOption } from './native-select'

afterEach(cleanup)

// A toolbar or a row of a form holds a field beside a button: they stand level only while both
// are equally tall, at the 34 px the look draws.
describe('a control of the admin application', () => {
  it('is 34 px tall, a button level with a field and a select', () => {
    render(
      <>
        <Button>Search</Button>
        <Input aria-label="Query" />
        <NativeSelect aria-label="Status">
          <NativeSelectOption value="any">Any</NativeSelectOption>
        </NativeSelect>
      </>,
    )

    for (const control of [
      screen.getByRole('button', { name: 'Search' }),
      screen.getByLabelText('Query'),
      screen.getByLabelText('Status'),
    ]) {
      expect(control.className).toMatch(/(^|\s)h-8\.5(\s|$)/)
    }
  })
})
