import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TilesSkeleton } from './tiles'

afterEach(cleanup)

describe('TilesSkeleton', () => {
  it('draws a tile for each number, with the line of a note where one comes', () => {
    const { container } = render(<TilesSkeleton notes={[false, true, false]} />)

    const lines = Array.from(
      container.querySelector('[aria-hidden=true]')!.children,
      (tile) => tile.children.length,
    )
    expect(lines).toEqual([2, 3, 2])
  })
})
