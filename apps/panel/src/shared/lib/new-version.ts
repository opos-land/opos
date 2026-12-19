import { matchPath } from 'react-router'

// A panel left open across a deployment runs the build it started with. The server that serves the
// panel names the commit it deploys in a header of every answer (infra/docker/Caddyfile), which
// the page compares with the one it started with; and a part of the old build the page loads late
// is gone from the new deployment, so the page reloads to the new build instead of breaking.

const COMMIT_HEADER = 'x-opos-commit'
const CHECK_EVERY = 5 * 60_000
const RELOADED_KEY = 'opos.panel.stale-chunk-reload'
// A part still missing this soon after the reload for it is not the old build's: the error shows.
const RELOAD_AGAIN_AFTER = 30_000

/**
 * The commit the panel's server deploys now; `null` where it names none: the dev server, a
 * failed request.
 */
export async function deployedCommit(fetch: typeof globalThis.fetch = globalThis.fetch) {
  try {
    const response = await fetch('/', { method: 'HEAD', cache: 'no-store' })
    const commit = response.headers.get(COMMIT_HEADER)
    return response.ok && commit && commit !== 'unknown' ? commit : null
  } catch {
    return null
  }
}

export interface WatchOptions {
  /** Called once, when the server deploys another commit than the page started with. */
  onNewVersion: () => void
  fetch?: typeof globalThis.fetch
  every?: number
}

/**
 * Asks for the deployed commit now, every few minutes and whenever the tab is shown again; the
 * first commit it learns is the page's own. Gives back the function that stops it.
 */
export function watchForNewVersion({ onNewVersion, fetch, every = CHECK_EVERY }: WatchOptions) {
  let own: string | null = null
  let stopped = false
  let asking = false

  const check = async () => {
    if (asking) return
    asking = true
    const commit = await deployedCommit(fetch)
    asking = false
    if (stopped || commit === null) return
    if (own === null) own = commit
    else if (commit !== own) {
      stop()
      onNewVersion()
    }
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
