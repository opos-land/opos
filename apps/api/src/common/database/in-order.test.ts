import { describe, expect, it } from 'vitest'
import { inOrder } from './in-order'

const failing = (message: string, afterMs: number) =>
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error(message)), afterMs))

describe('inOrder', () => {
  it('answers every step in the order given, a step that is no promise as it is', async () => {
    expect(await inOrder(Promise.resolve(1), undefined, Promise.resolve('three'))).toEqual([
      1,
      undefined,
      'three',
    ])
  })

  it('throws what the first failed step in order threw, whichever failed first in time', async () => {
    const steps = inOrder(Promise.resolve(1), failing('the lock', 20), failing('what followed', 0))

    await expect(steps).rejects.toThrow('the lock')
  })

  it('waits for every step before it throws, so none fails unheard', async () => {
    let settled = false
    const slow = new Promise((resolve) => setTimeout(resolve, 20)).then(() => (settled = true))

    await expect(inOrder(failing('first', 0), slow)).rejects.toThrow('first')

    expect(settled).toBe(true)
  })
})
