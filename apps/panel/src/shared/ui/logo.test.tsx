import { cleanup, render } from '@testing-library/react'
import { type ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Logo, LogoMark } from './logo'

afterEach(cleanup)

/** The outlines of a drawing's one path, each as the points it names, in order. */
function outlines(drawing: ReactElement) {
  const d = render(drawing).container.querySelector('path')?.getAttribute('d') ?? ''
  return d
    .split('M')
    .filter(Boolean)
    .map((outline) => {
      const numbers = (outline.match(/-?\d*\.?\d+/g) ?? []).map(Number)
      return numbers.flatMap((value, i) => (i % 2 ? [] : [[value, numbers[i + 1] ?? NaN] as const]))
    })
}

describe('LogoMark', () => {
  // Two drawings of the opossum would show two different animals beside each other.
  it('is the logo’s opossum alone, drawn as the logo draws it and at its scale', () => {
    const mark = outlines(<LogoMark />)
    // The logo draws its opossum first, as the designer's file does.
    const opossum = outlines(<Logo />).slice(0, mark.length)

    expect(opossum.map((outline) => outline.length)).toEqual(mark.map((outline) => outline.length))
    // Each point of the mark stands where the logo's stands, moved by one offset.
    const [mx, my] = mark[0]![0]!
    const [ox, oy] = opossum[0]![0]!
    mark.forEach((outline, i) =>
      outline.forEach(([x, y], j) => {
        const [lx, ly] = opossum[i]![j]!
        expect(lx - x).toBeCloseTo(ox - mx, 0)
        expect(ly - y).toBeCloseTo(oy - my, 0)
      }),
    )
  })
})
