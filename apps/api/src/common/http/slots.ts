import { ApiError } from '../errors/api-error'

/** The answer to a request that waited too long for a slot. */
const busy = (what: string) =>
  new ApiError(
    503,
    'request.busy',
    `Too many ${what} at once`,
    undefined,
    { 'Retry-After': '1' },
    { expected: true },
  )

/** The refusal of a wait its request gave up, which nobody reads. */
const givenUp = () => new Error('The request was given up while it waited for a slot')

interface Waiter {
  key: string
  grant: (release: () => void) => void
}

/**
 * How many of a costly kind of request one process runs at once: `size` in all and `perKey` of
 * one key, such as an account, so that one key cannot hold them all. A request waits for a slot in
 * arrival order, among those its key's share lets go; past `timeoutMs` it gives up with 503
 * request.busy.
 */
export class Slots {
  private used = 0
  private readonly usedBy = new Map<string, number>()
  private readonly waiting: Waiter[] = []

  constructor(
    private readonly size: number,
    private readonly perKey: number,
    private readonly timeoutMs: number,
    private readonly what = 'requests',
  ) {}

  /**
   * A slot for `key`: the function it resolves to releases it, once however often it is called.
   * `left` gives the wait up, as a request whose client went away: it takes no slot, which nothing
   * would give back.
   */
  take(key: string, left?: AbortSignal): Promise<() => void> {
    if (left?.aborted) return Promise.reject(givenUp())
    if (this.fits(key)) return Promise.resolve(this.grant(key))
    return new Promise((resolve, reject) => {
      const leave = (error: Error) => {
        clearTimeout(timer)
        left?.removeEventListener('abort', abort)
        const index = this.waiting.indexOf(waiter)
        if (index !== -1) this.waiting.splice(index, 1)
        reject(error)
      }
      const abort = () => leave(givenUp())
      const waiter: Waiter = {
        key,
        grant: (release) => {
          clearTimeout(timer)
          left?.removeEventListener('abort', abort)
          resolve(release)
        },
      }
      const timer = setTimeout(() => leave(busy(this.what)), this.timeoutMs)
      left?.addEventListener('abort', abort, { once: true })
      this.waiting.push(waiter)
    })
  }

  private fits(key: string) {
    return this.used < this.size && (this.usedBy.get(key) ?? 0) < this.perKey
  }

  private grant(key: string): () => void {
    this.used++
    this.usedBy.set(key, (this.usedBy.get(key) ?? 0) + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      this.used--
      const left = (this.usedBy.get(key) ?? 1) - 1
      if (left > 0) this.usedBy.set(key, left)
      else this.usedBy.delete(key)
      this.next()
    }
  }

  private next() {
    const index = this.waiting.findIndex((waiter) => this.fits(waiter.key))
    const [waiter] = index === -1 ? [] : this.waiting.splice(index, 1)
    waiter?.grant(this.grant(waiter.key))
  }
}
