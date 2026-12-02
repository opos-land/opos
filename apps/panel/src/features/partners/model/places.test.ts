import { type Partner } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { placeAmongSize } from './places'

const partner = (id: string, size: Partner['size'], position: number): Partner => ({
  id,
  sectionId: 'sponsors',
  name: id,
  size,
  url: null,
  description: null,
  position,
  hidden: false,
  logo: null,
})

// As the list answers them: largest first, then in their places (docs/specs/0018, N2).
const listed = [
  partner('large-a', 'large', 3),
  partner('medium-a', 'medium', 1),
  partner('medium-b', 'medium', 4),
  partner('medium-c', 'medium', 5),
  partner('small-a', 'small', 2),
]

describe('the place a partner moves to', () => {
  it('is that of the partner of its size before or after it', () => {
    expect(placeAmongSize(listed, 'medium-b', 'up')).toBe(1)
    expect(placeAmongSize(listed, 'medium-b', 'down')).toBe(5)
    expect(placeAmongSize(listed, 'medium-c', 'up')).toBe(4)
  })

  it('is none past the first or the last of its size, whatever stands beside it', () => {
    expect(placeAmongSize(listed, 'medium-a', 'up')).toBeNull()
    expect(placeAmongSize(listed, 'medium-c', 'down')).toBeNull()
    expect(placeAmongSize(listed, 'large-a', 'down')).toBeNull()
    expect(placeAmongSize(listed, 'small-a', 'up')).toBeNull()
    expect(placeAmongSize(listed, 'unknown', 'up')).toBeNull()
  })
})
