import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../errors/api-error'
import { Slots } from './slots'

afterEach(() => {
  vi.useRealTimers()
})

describe('Slots', () => {
  it('gives as many slots at once as it has, and the next one when one is released', async () => {
    const slots = new Slots(2, 2, 1000)
    const first = await slots.take('a')
    await slots.take('b')
    let third = false
    const waiting = slots.take('c').then((release) => {
      third = true
      return release
    })
    await Promise.resolve()
    expect(third).toBe(false)

    first()
    await waiting
    expect(third).toBe(true)
  })

  it('gives one key no more than its share, while another key goes ahead', async () => {
    const slots = new Slots(3, 1, 1000)
    const ofA = await slots.take('a')
    let secondOfA = false
    void slots.take('a').then(() => (secondOfA = true))
    await slots.take('b')
    await Promise.resolve()
    expect(secondOfA).toBe(false)

    ofA()
    await vi.waitFor(() => expect(secondOfA).toBe(true))
  })

  it('answers 503 request.busy to a taker that waited too long, and gives its turn up', async () => {
    vi.useFakeTimers()
    const slots = new Slots(1, 1, 1000)
    const held = await slots.take('a')
    const late = slots.take('b')
    const refused = expect(late).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ApiError && error.getStatus() === 503 && error.code === 'request.busy',
    )
    await vi.advanceTimersByTimeAsync(1000)
    await refused

    held()
    // The slot went to nobody: the next taker has it at once.
    const next = slots.take('c')
    await vi.advanceTimersByTimeAsync(0)
    await expect(next).resolves.toBeTypeOf('function')
  })

  // A request whose client left while it waited takes no slot: given one, it would never answer,
  // and nothing would give the slot back.
  it('drops a taker whose wait was given up, and gives the slot to the next', async () => {
    const slots = new Slots(1, 1, 60_000)
    const held = await slots.take('a')
    const gone = new AbortController()
    const left = slots.take('b', gone.signal)
    const refused = expect(left).rejects.toThrow()
    let next = false
    void slots.take('c').then(() => (next = true))

    gone.abort()
    await refused
    held()
    await vi.waitFor(() => expect(next).toBe(true), { timeout: 100 })
  })

  it('gives no slot to a taker whose wait was given up before it asked', async () => {
    const slots = new Slots(1, 1, 1000)
    const gone = new AbortController()
    gone.abort()

    await expect(slots.take('a', gone.signal)).rejects.toThrow()
    await expect(slots.take('b')).resolves.toBeTypeOf('function')
  })

  it('counts a slot released twice once', async () => {
    const slots = new Slots(1, 1, 1000)
    const release = await slots.take('a')
    release()
    release()
    await slots.take('a')
    let other = false
    void slots.take('b').then(() => (other = true))
    await Promise.resolve()
    expect(other).toBe(false)
  })
})
