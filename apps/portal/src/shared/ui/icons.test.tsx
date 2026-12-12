import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it } from 'vitest'
import { LocationIcon, TicketIcon } from './icons'

afterEach(cleanup)

/** The path of a Material Symbol as the icon set ships it. */
const shipped = (name: string) =>
  /\bd="([^"]+)"/.exec(
    readFileSync(
      createRequire(import.meta.url).resolve(`@material-symbols/svg-400/rounded/${name}.svg`),
      'utf8',
    ),
  )![1]

// The icons of the screens are Material Symbols, the set the designer's brief draws with.
describe('the icons', () => {
  it('draw the Material Symbol they name, in the current color', () => {
    const { container } = render(<TicketIcon />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 -960 960 960')
    expect(svg.getAttribute('fill')).toBe('currentColor')
    expect(svg.querySelector('path')!.getAttribute('d')).toBe(shipped('confirmation_number'))
  })

  it('are hidden from a screen reader and take a size from the caller', () => {
    const { container } = render(<LocationIcon className="size-3" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('class')).toContain('size-3')
    expect(svg.getAttribute('class')).not.toContain('size-4')
  })
})
