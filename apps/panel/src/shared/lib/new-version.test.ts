import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deployedCommit, reloadOnStaleChunk, watchForNewVersion } from './new-version'

const answer = (commit: string | null, status = 200) =>
  new Response(null, { status, headers: commit === null ? {} : { 'x-opos-commit': commit } })

/** A fetch answering each request with the next commit, and the last one once they run out. */
function server(...commits: (string | null)[]) {
  const requests: { input: unknown; init: RequestInit | undefined }[] = []
  const fetch = vi.fn((input: unknown, init?: RequestInit) => {
    requests.push({ input, init })
    const commit = commits.length > 1 ? commits.shift()! : commits[0]!
    return Promise.resolve(answer(commit))
  })
  return { fetch: fetch as unknown as typeof globalThis.fetch, requests }
}

/** Lets the pending checks finish. */
const settle = () => vi.advanceTimersByTimeAsync(0)

function showTab(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('deployedCommit', () => {
  it('asks the page itself, past every cache, for the commit its server deploys', async () => {
    const { fetch, requests } = server('abc123')

    expect(await deployedCommit(fetch)).toBe('abc123')
    expect(requests).toEqual([{ input: '/', init: { method: 'HEAD', cache: 'no-store' } }])
  })

  it('knows no commit where the server names none, names an unknown one, fails or is not there', async () => {
    expect(await deployedCommit(server(null).fetch)).toBeNull()
    expect(await deployedCommit(server('unknown').fetch)).toBeNull()
    expect(await deployedCommit(() => Promise.resolve(answer('abc123', 502)))).toBeNull()
    expect(await deployedCommit(() => Promise.reject(new TypeError('offline')))).toBeNull()
  })
})

describe('watchForNewVersion', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    showTab('visible')
  })

  it('says nothing while the server deploys the commit the page started with', async () => {
    const { fetch, requests } = server('abc123')
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(3000)
    stop()

    expect(requests).toHaveLength(4)
    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('tells once that another commit is deployed, and then stops asking', async () => {
    const { fetch, requests } = server('abc123', 'abc123', 'def456')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(5000)

    expect(onNewVersion).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(3)
  })

  it('asks again as soon as the tab is shown, not while it is hidden', async () => {
    const { fetch, requests } = server('abc123', 'def456')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, fetch, every: 60_000 })
    await settle()

    showTab('hidden')
    await settle()
    expect(requests).toHaveLength(1)

    showTab('visible')
    await settle()
    expect(onNewVersion).toHaveBeenCalledOnce()
  })

  it("takes the first commit it learns as the page's own, when the first request fails", async () => {
    const { fetch } = server(null, 'abc123', 'abc123')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(3000)

    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('sends no second request while one is out', async () => {
    let answer: (response: Response) => void = () => {}
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    )
    watchForNewVersion({ onNewVersion: vi.fn(), fetch, every: 1000 })

    showTab('visible')
    await vi.advanceTimersByTimeAsync(3000)
    expect(fetch).toHaveBeenCalledOnce()

    answer(new Response(null, { headers: { 'x-opos-commit': 'abc123' } }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('tells nothing of an answer that comes after it was stopped', async () => {
    let answer: (response: Response) => void = () => {}
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { headers: { 'x-opos-commit': 'abc123' } }))
      .mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            answer = resolve
          }),
      )
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, fetch, every: 1000 })
    await settle()
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetch).toHaveBeenCalledTimes(2)

    stop()
    answer(new Response(null, { headers: { 'x-opos-commit': 'def456' } }))
    await settle()

    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('asks nothing more once stopped', async () => {
    const { fetch, requests } = server('abc123', 'def456')
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, fetch, every: 1000 })
    await settle()

    stop()
    await vi.advanceTimersByTimeAsync(5000)
    showTab('visible')
    await settle()

    expect(requests).toHaveLength(1)
    expect(onNewVersion).not.toHaveBeenCalled()
  })
})

describe('reloadOnStaleChunk', () => {
  let remove: () => void = () => {}

  beforeEach(() => {
    sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    remove()
  })

  const failChunk = () => {
    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)
    return event
  }

  it('reloads the page when a part of the build it asks for is gone, keeping the error back', () => {
    const reload = vi.fn()
    remove = reloadOnStaleChunk({ reload, now: () => 1_000_000 })

    const event = failChunk()

    expect(reload).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it('lets the error through when the page was reloaded for it a moment ago', () => {
    const reload = vi.fn()
    let time = 1_000_000
    remove = reloadOnStaleChunk({ reload, now: () => time })

    failChunk()
    time += 5000
    const again = failChunk()

    expect(reload).toHaveBeenCalledOnce()
    expect(again.defaultPrevented).toBe(false)
  })

  it('reloads again for a part gone much later', () => {
    const reload = vi.fn()
    let time = 1_000_000
    remove = reloadOnStaleChunk({ reload, now: () => time })

    failChunk()
    time += 60_000
    failChunk()

    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('lets the error through where the browser cannot remember the reload for the next page', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const reload = vi.fn()
    remove = reloadOnStaleChunk({ reload, now: () => 1_000_000 })

    let event: Event
    try {
      event = failChunk()
    } finally {
      blocked.mockRestore()
    }

    expect(reload).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it.each(['/scanner', '/scanner/', '/SCANNER'])('never reloads the scanner at %s', (path) => {
    window.history.replaceState(null, '', path)
    const reload = vi.fn()
    remove = reloadOnStaleChunk({ reload, now: () => 1_000_000 })

    const event = failChunk()

    expect(reload).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('reloads a page whose address only starts like the scanner', () => {
    window.history.replaceState(null, '', '/scanners')
    const reload = vi.fn()
    remove = reloadOnStaleChunk({ reload, now: () => 1_000_000 })

    failChunk()

    expect(reload).toHaveBeenCalledOnce()
  })
})
