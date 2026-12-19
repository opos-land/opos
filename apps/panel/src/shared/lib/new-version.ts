import { matchPath } from 'react-router'

// A panel left open across a deployment runs the build it started with. Every build names its
// entry script, whose file name carries the build's hash, in index.html: the page compares the
// one it runs with the one the server's index.html names now. And a part of the old build the
// page loads late is gone from the new deployment, so the page reloads to the new build instead of
// breaking.

const ENTRY = 'script[type="module"][src]'
const CHECK_EVERY = 5 * 60_000
const RELOADED_KEY = 'opos.panel.stale-chunk-reload'
// A part still missing this soon after the reload for it is not the old build's: the error shows.
const RELOAD_AGAIN_AFTER = 30_000

const entryOf = (document: Document) => document.querySelector(ENTRY)?.getAttribute('src') ?? null

/** The entry script of the build the page runs; `null` in a page without one. */
export const ownEntry = () => entryOf(document)

/**
 * The entry script the server's index.html names now; `null` where it names none or the request
 * fails. The document is revalidated with the server, which answers 304 with no body while the
 * deployment is the same.
 */
export async function deployedEntry(fetch: typeof globalThis.fetch = globalThis.fetch) {
  try {
    const response = await fetch('/', { cache: 'no-cache' })
    if (!response.ok) return null
    return entryOf(new DOMParser().parseFromString(await response.text(), 'text/html'))
  } catch {
    return null
  }
}

export interface WatchOptions {
  /** Called once, when the server deploys another build than the page runs. */
  onNewVersion: () => void
  /** The page's own entry script; with none, nothing is watched. */
  own?: string | null
  fetch?: typeof globalThis.fetch
  every?: number
}

/**
 * Asks for the deployed build now, every few minutes and whenever the tab is shown again. Gives
 * back the function that stops it.
 */
export function watchForNewVersion({
  onNewVersion,
  own = ownEntry(),
  fetch,
  every = CHECK_EVERY,
}: WatchOptions) {
  if (own === null) return () => {}
  let stopped = false
  let asking = false

  const check = async () => {
    if (asking) return
    asking = true
    const entry = await deployedEntry(fetch)
    asking = false
    if (stopped || entry === null || entry === own) return
    stop()
    onNewVersion()
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible') void check()
  }
  const timer = setInterval(() => void check(), every)
  document.addEventListener('visibilitychange', onVisibility)
  void check()

  function stop() {
    stopped = true
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
  }
  return stop
}

function readReloaded() {
  try {
    return Number(window.sessionStorage.getItem(RELOADED_KEY) ?? 0)
  } catch {
    return 0
  }
}

/** Whether the time of the reload is kept for the page that comes after it. */
function writeReloaded(time: number) {
  try {
    window.sessionStorage.setItem(RELOADED_KEY, String(time))
    return true
  } catch {
    return false
  }
}

export interface StaleChunkOptions {
  reload?: () => void
  now?: () => number
}

/**
 * Reloads the page when Vite fails to load a part of the build (`vite:preloadError`), once in a
 * while, and never on the scanner, which is not interrupted. Where the browser cannot keep the
 * time of the reload for the next page, which could then reload again at once, the error shows.
 * Gives back the function that removes the listener.
 */
export function reloadOnStaleChunk({
  reload = () => window.location.reload(),
  now = Date.now,
}: StaleChunkOptions = {}) {
  const onError = (event: Event) => {
    if (matchPath('/scanner', window.location.pathname)) return
    const time = now()
    if (time - readReloaded() < RELOAD_AGAIN_AFTER) return
    if (!writeReloaded(time)) return
    event.preventDefault()
    reload()
  }
  window.addEventListener('vite:preloadError', onError)
  return () => window.removeEventListener('vite:preloadError', onError)
}
