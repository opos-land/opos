import { describe, expect, it } from 'vitest'
import { answered, inOrder } from './in-order'

const failing = (message: string, afterMs: number) =>
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error(message)), afterMs))

/** A statement the database refused, as drizzle throws it: the Postgres error is its cause. */
const refused = (code: string) =>
  Promise.reject(
    new Error('Failed query', {
      cause: Object.assign(new Error(code), { severity: 'ERROR', code }),
    }),
  )
/** What the database answers to every statement behind one that ended the transaction. */
const IN_FAILED_TRANSACTION = '25P02'
const codeOf = (error: unknown) => ((error as Error).cause as { code: string }).code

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

  it('throws what ended the transaction, not what failed behind it in an earlier step', async () => {
    // A step sent first whose later statement went out behind the one the database refused.
    const steps = inOrder(refused(IN_FAILED_TRANSACTION), refused('40P01'))

    expect(codeOf(await steps.catch((error: unknown) => error))).toBe('40P01')
  })

  it('throws the failure behind a failed transaction when nothing else says what failed', async () => {
    const steps = inOrder(Promise.resolve(1), refused(IN_FAILED_TRANSACTION))

    expect(codeOf(await steps.catch((error: unknown) => error))).toBe(IN_FAILED_TRANSACTION)
  })

  it('waits for every step before it throws, so none fails unheard', async () => {
    let settled = false
    const slow = new Promise((resolve) => setTimeout(resolve, 20)).then(() => (settled = true))

    await expect(inOrder(failing('first', 0), slow)).rejects.toThrow('first')

    expect(settled).toBe(true)
  })
})

describe('answered', () => {
  it('waits for every step and leaves a step that refused to whoever judges it', async () => {
    let settled = false
    const slow = new Promise((resolve) => setTimeout(resolve, 20)).then(() => (settled = true))
    const refusal = failing('not this order', 0)

    await expect(answered([refusal, undefined, slow])).resolves.toBeUndefined()

    expect(settled).toBe(true)
    await expect(refusal).rejects.toThrow('not this order')
  })

  it('throws what ended the transaction, whichever step it was sent in', async () => {
    const steps = answered([
      failing('judged first', 0),
      refused(IN_FAILED_TRANSACTION),
      refused('40P01'),
    ])

    expect(codeOf(await steps.catch((error: unknown) => error))).toBe('40P01')
  })

  it('leaves the failure behind a failed transaction to the step it is in', async () => {
    await expect(answered([refused(IN_FAILED_TRANSACTION)])).resolves.toBeUndefined()
  })
})
