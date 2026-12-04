// Runs a command that may take much of the machine, the pre-push hook's typecheck and tests or
// pnpm test, under a memory cap: in a systemd scope of its own that may not pass MEMORY_CAP (8G by
// default) nor swap, so that the kernel stops the run rather than the machine, WSL's VM with
// Docker and the local stack in it. Every Node process keeps a heap of 4 GiB unless NODE_OPTIONS
// gives one. Where systemd's user manager does not run, as on macOS, the command runs uncapped.
// MEMORY_CAP=off runs it uncapped too.

import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const DEFAULT_CAP = '8G'
const HEAP = '--max-old-space-size=4096'

/** Runs a command; `inherit` hands it the terminal. ENOENT is the shell's 127. */
export function nodeRun(file, args, { env = process.env, inherit = false } = {}) {
  const result = spawnSync(file, args, { env, stdio: inherit ? 'inherit' : 'ignore' })
  if (result.error) return { status: 127, signal: null }
  return { status: result.status, signal: result.signal }
}

/** Runs `args` under the cap and returns the status to end with. */
export function capped({ args = process.argv.slice(2), env = process.env, run = nodeRun, log }) {
  if (args.length === 0) {
    log('usage: node scripts/memory-cap.mjs <command> [argument...]')
    return 2
  }
  const size = env.MEMORY_CAP || DEFAULT_CAP
  const options = env.NODE_OPTIONS ?? ''
  const vars = /--max-old-space-size/.test(options)
    ? env
    : { ...env, NODE_OPTIONS: [options, HEAP].filter(Boolean).join(' ') }
  if (size === 'off') {
    const { status, signal } = run(args[0], args.slice(1), { env, inherit: true })
    return status ?? (signal ? 128 : 1)
  }

  const scope = ['--user', '--scope', '--quiet']
  let file = args[0]
  let words = args.slice(1)
  if (run('systemd-run', [...scope, 'true'], { env }).status === 0) {
    file = 'systemd-run'
    words = [...scope, '-p', `MemoryMax=${size}`, '-p', 'MemorySwapMax=0', '--', ...args]
  } else if (!env.CI) {
    log('no memory cap: systemd-run --user cannot make a scope here, so the run is uncapped')
  }
  const { status, signal } = run(file, words, { env: vars, inherit: true })
  if (signal === 'SIGKILL' || status === 137) {
    log(`the run went past its memory cap of ${size}; MEMORY_CAP=<size> sets another`)
    return 137
  }
  return status ?? 1
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = capped({ log: console.error })
}
