import { afterEach, describe, expect, it, vi } from 'vitest'
import { atLeast } from './at-least'

afterEach(() => {
  vi.useRealTimers()
})

describe('atLeast', () => {
  it('answers what the work answered, no sooner than its time', async () => {
    vi.useFakeTimers()
    let answered = false
    const answer = atLeast(1000, () => Promise.resolve('done')).then((value) => {
      answered = true
      return value
    })

    await vi.advanceTimersByTimeAsync(999)
    expect(answered).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await expect(answer).resolves.toBe('done')
  })

  it('fails as the work failed, no sooner than its time', async () => {
    vi.useFakeTimers()
    let failed = false
    const answer = atLeast(1000, () => Promise.reject(new Error('refused'))).catch(
      (error: unknown) => {
        failed = true
        return error
      },
    )

    await vi.advanceTimersByTimeAsync(999)
    expect(failed).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await answer).toEqual(new Error('refused'))
  })

  it('adds nothing to work that took longer', async () => {
    vi.useFakeTimers()
    const answer = atLeast(1000, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      return 'late'
    })

    await vi.advanceTimersByTimeAsync(1500)
    await expect(answer).resolves.toBe('late')
  })
})
