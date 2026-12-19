import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deployedEntry, ownEntry, reloadOnStaleChunk, watchForNewVersion } from './new-version'

/** The document of a build whose entry script is `index-<build>.js`, as Vite writes it. */
const page = (build: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="/assets/index-${build}.js"></script></head><body><div id="root"></div></body></html>`

const OWN = '/assets/index-A.js'

/** A fetch answering each request with the document of the next build, and of the last one once they run out; `null` fails it with the document of a build Z. */
function server(...builds: (string | null)[]) {
  const requests: { input: unknown; init: RequestInit | undefined }[] = []
  const fetch = vi.fn((input: unknown, init?: RequestInit) => {
    requests.push({ input, init })
    const build = builds.length > 1 ? builds.shift()! : builds[0]!
    return Promise.resolve(
      build === null ? new Response(page('Z'), { status: 502 }) : new Response(page(build)),
    )
  })
  return { fetch: fetch as unknown as typeof globalThis.fetch, requests }
}

/** A fetch whose second and later requests wait until the test answers them with a build. */
function slowServer() {
  let answer: (build: string) => void = () => {}
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        answer = (build) => resolve(new Response(page(build)))
      }),
  )
  return { fetch, answer: (build: string) => answer(build) }
}

/** Lets the pending checks finish. */
const settle = () => vi.advanceTimersByTimeAsync(0)

function showTab(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('ownEntry', () => {
  afterEach(() => {
    document.head.innerHTML = ''
  })

  it('reads the entry script of the build the page runs', () => {
    document.head.innerHTML = '<script type="module" crossorigin src="/assets/index-A.js"></script>'

    expect(ownEntry()).toBe(OWN)
  })

  it('knows none in a page without one', () => {
    expect(ownEntry()).toBeNull()
  })
})

describe('deployedEntry', () => {
  it("reads the entry script of the deployed build from the page's document, revalidated with the server", async () => {
    const { fetch, requests } = server('B')

    expect(await deployedEntry(fetch)).toBe('/assets/index-B.js')
    expect(requests).toEqual([{ input: '/', init: { cache: 'no-cache' } }])
  })

  it('knows none where the document names none, the server fails or is not there', async () => {
    expect(
      await deployedEntry(() => Promise.resolve(new Response('<p>maintenance</p>'))),
    ).toBeNull()
    expect(await deployedEntry(server(null).fetch)).toBeNull()
    expect(await deployedEntry(() => Promise.reject(new TypeError('offline')))).toBeNull()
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

  it('says nothing while the server deploys the build the page runs', async () => {
    const { fetch, requests } = server('A')
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(3000)
    stop()

    expect(requests).toHaveLength(4)
    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('tells once that another build is deployed, and then stops asking', async () => {
    const { fetch, requests } = server('A', 'A', 'B')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(5000)

    expect(onNewVersion).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(3)
  })

  it('tells at the first answer when the build was replaced before it', async () => {
    const { fetch } = server('B')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })

    await settle()

    expect(onNewVersion).toHaveBeenCalledOnce()
  })

  it('takes a failed request for no news', async () => {
    const { fetch } = server(null, 'A')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })

    await settle()
    await vi.advanceTimersByTimeAsync(3000)

    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('asks again as soon as the tab is shown, not while it is hidden', async () => {
    const { fetch, requests } = server('A', 'B')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 60_000 })
    await settle()

    showTab('hidden')
    await settle()
    expect(requests).toHaveLength(1)

    showTab('visible')
    await settle()
    expect(onNewVersion).toHaveBeenCalledOnce()
  })

  it('sends no second request while one is out', async () => {
    const { fetch, answer } = slowServer()
    watchForNewVersion({ onNewVersion: vi.fn(), own: OWN, fetch, every: 1000 })

    showTab('visible')
    await vi.advanceTimersByTimeAsync(3000)
    expect(fetch).toHaveBeenCalledOnce()

    answer('A')
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('tells nothing of an answer that comes after it was stopped', async () => {
    const { fetch, answer } = slowServer()
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })

    stop()
    answer('B')
    await settle()

    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('asks nothing more once stopped', async () => {
    const { fetch, requests } = server('A', 'B')
    const onNewVersion = vi.fn()
    const stop = watchForNewVersion({ onNewVersion, own: OWN, fetch, every: 1000 })
    await settle()

    stop()
    await vi.advanceTimersByTimeAsync(5000)
    showTab('visible')
    await settle()

    expect(requests).toHaveLength(1)
    expect(onNewVersion).not.toHaveBeenCalled()
  })

  it('asks nothing where the page knows no build of its own', async () => {
    const { fetch, requests } = server('B')
    const onNewVersion = vi.fn()
    watchForNewVersion({ onNewVersion, own: null, fetch, every: 1000 })

    await vi.advanceTimersByTimeAsync(3000)

    expect(requests).toHaveLength(0)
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
