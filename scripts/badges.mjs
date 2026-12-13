// The JSON of a badge of the README in shields.io's endpoint shape, which the badges workflow writes
// into the branch badges (docs/adr/0163-publish-the-readmes-badges-from-a-workflow-that-writes-the-badges-branch.md):
// an environment's release, coloured by the state of its latest deployment on GitHub.
//
//   node scripts/badges.mjs production <state> <tag>             production's release tag
//   node scripts/badges.mjs dev <state> <commit> [pull request]  Dev's pull request, or its commit
import { fileURLToPath } from 'node:url'

const USAGE =
  'Usage: node scripts/badges.mjs production <state> <tag> | dev <state> <commit> [pull request]'

/** shields.io's colour of a state of a GitHub deployment. */
export function color(state) {
  if (state === 'success') return 'success'
  if (state === 'failure' || state === 'error') return 'critical'
  if (['queued', 'pending', 'in_progress', 'waiting'].includes(state)) return 'yellow'
  return 'inactive'
}

/** What names the release of an environment; throws on arguments it cannot read. */
function message(environment, release, pull) {
  if (environment === 'production') return release || 'none'
  if (environment !== 'dev') throw new Error(`No such environment: ${environment}`)
  if (pull) {
    if (!/^[1-9]\d*$/.test(pull)) throw new Error(`Not a pull request: ${pull}`)
    return `#${pull}`
  }
  return release ? release.slice(0, 7) : 'none'
}

/** The badge of `[environment, state, release, pull request]`. */
export function badge([environment, state = '', release = '', pull = '']) {
  return {
    schemaVersion: 1,
    label: environment,
    message: message(environment, release, pull),
    color: color(state),
  }
}

/** Prints the badge's JSON; 1 with the reason for arguments it cannot read. */
export function main(args, out = console.log, error = console.error) {
  try {
    out(JSON.stringify(badge(args)))
    return 0
  } catch (failure) {
    error(failure.message)
    error(USAGE)
    return 1
  }
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
