// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { barActionClass, secondaryActionClass } from './actions'

// The outline variant of shadcn/ui paints its border in `--input` at night; an action of the
// paper keeps its own border in both themes.
describe('the actions of the paper', () => {
  it('outlines the secondary action in the muted ink by day and by night', () => {
    expect(secondaryActionClass.split(' ')).toContain('border-muted-foreground')
    expect(secondaryActionClass.split(' ')).toContain('dark:border-muted-foreground')
    expect(secondaryActionClass.split(' ')).not.toContain('dark:border-input')
  })

  it('outlines the header’s action in the faint input by day and by night', () => {
    expect(barActionClass.split(' ')).toContain('border-input/50')
    expect(barActionClass.split(' ')).toContain('dark:border-input/50')
    expect(barActionClass.split(' ')).not.toContain('dark:border-input')
  })
})
