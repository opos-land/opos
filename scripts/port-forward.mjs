// The port-forward of an operator's tool (tool:argo, tool:gatus): kubectl forwards a port of the
// loopback to a workload of the cluster and, once it is up, the default browser opens its address.
// It lasts until kubectl closes, on Ctrl-C.

import { spawn } from 'node:child_process'

/** The command that opens `url` in the default browser; under WSL the browser is Windows'. */
export function opener(url, { env, platform }) {
  if (env.WSL_DISTRO_NAME || platform === 'win32') return ['explorer.exe', [url]]
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]]
}

/** Starts kubectl in the background, what it prints piped, its errors on the terminal. */
/* node:coverage ignore next 2 */
export const nodeForward = (file, words, options) =>
  spawn(file, words, { ...options, stdio: ['ignore', 'pipe', 'inherit'] })

/**
 * Forwards `port` of the loopback to `targetPort` of `target` through `kubectl` (its kubeconfig
 * and namespace) and opens `url` in the browser once kubectl says it forwards; kubectl's status
 * when it closes, a signal's a failure. `command` names the tool in what it prints.
 */
export async function portForward(
  { kubectl, target, port, targetPort, url, command },
  { env, vars, forward, open, platform, print, error },
) {
  const forwarding = forward(
    'kubectl',
    [...kubectl, 'port-forward', target, `${port}:${targetPort}`],
    {
      env: vars,
    },
  )
  let opened = false
  forwarding.stdout.setEncoding('utf8')
  forwarding.stdout.on('data', (chunk) => {
    print(chunk)
    if (opened || !chunk.includes('Forwarding from')) return
    opened = true
    const [file, args] = opener(url, { env, platform })
    // Only a command that did not start failed: explorer.exe exits with 1 when it opened the page
    const result = open(file, args, { stdio: 'ignore' })
    if (result.error)
      error(`${command} could not open a browser (${result.error.message}): open ${url} yourself.`)
  })
  const code = await new Promise((resolve) => forwarding.on('close', (status) => resolve(status)))
  return code ?? 1
}
