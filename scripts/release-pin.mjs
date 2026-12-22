// The application of a release of an environment, which CI's release job writes into its branch
// release/<environment> and the environment's Argo CD deploys
// (docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md,
// docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md): the
// environment's overlay at the released commit, every image of the release from the registry at
// that commit, and the commit on every pod, which the API and the frontends name in X-Opos-Commit.
// Reads ENVIRONMENT, COMMIT, REGISTRY, REPOSITORY and, for a release started by hand, ATTEMPT from
// the environment and prints the file. With `mark`, it marks the application on its input with
// ATTEMPT alone: a rollback's application comes from the generator of the commit it returns to,
// which may predate the mark, so the release marks it with its own copy of this script, which
// therefore imports nothing but Node's own modules.
//
//   ENVIRONMENT=production COMMIT=<sha> REGISTRY=rg.fr-par.scw.cloud/<namespace> \
//     REPOSITORY=<owner>/<name> [ATTEMPT=<run id>-<run attempt>] node scripts/release-pin.mjs
//   ATTEMPT=<run id>-<run attempt> node scripts/release-pin.mjs mark < application.yaml
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The images of a release, as infra/k8s/base names them. */
export const IMAGES = [
  'opos-api',
  'opos-tools',
  'opos-backup',
  'opos-portal',
  'opos-panel',
  'opos-admin',
  'opos-portal-head',
  'opos-sourcemaps',
]

/** The environments released so, each with the branch it runs and how it is released again. */
export const ENVIRONMENTS = {
  production: {
    branch: 'main',
    again:
      'A rollback writes an earlier released commit here, through the release-production workflow.',
  },
  dev: {
    branch: 'develop',
    again: 'The release-dev workflow writes the head of develop here again.',
  },
}

const SETTINGS = {
  ENVIRONMENT: { test: (value) => Object.hasOwn(ENVIRONMENTS, value) },
  COMMIT: /^[0-9a-f]{40}$/,
  // A namespace of Scaleway's Container Registry
  REGISTRY: /^rg\.[a-z]+-[a-z]+\.scw\.cloud\/[a-z0-9][a-z0-9-]*$/,
  REPOSITORY: /^[\w.-]+\/[\w.-]+$/,
  // The run and its attempt of a release started by hand, empty for ci's
  ATTEMPT: /^(\d+-\d+)?$/,
}

/** The application's YAML for the settings of `env`; throws on one it cannot name. */
export function releaseApplication(env) {
  for (const [name, pattern] of Object.entries(SETTINGS)) {
    if (!pattern.test(env[name] ?? '')) throw new Error(`${name} cannot be '${env[name] ?? ''}'`)
  }
  const { ENVIRONMENT: environment, COMMIT: commit, REGISTRY: registry } = env
  const { REPOSITORY: repository, ATTEMPT: attempt = '' } = env
  const { branch, again } = ENVIRONMENTS[environment]
  const images = IMAGES.map((name) => `        - ${name}=${registry}/${name}:${commit}`)
  const application = [
    `# The release of ${environment}: the commit ${commit} of ${branch}, written by CI's release job.`,
    `# ${again}`,
    'apiVersion: argoproj.io/v1alpha1',
    'kind: Application',
    'metadata:',
    '  name: opos',
    '  namespace: argocd',
    'spec:',
    // The project of the cluster-config unit that admits OPOS's namespace and its kinds alone
    // (docs/adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md)
    '  project: opos',
    '  source:',
    `    repoURL: https://github.com/${repository}`,
    `    targetRevision: ${commit}`,
    `    path: infra/k8s/overlays/${environment}`,
    '    kustomize:',
    '      images:',
    ...images,
    '      commonAnnotations:',
    `        opos.land/commit: '${commit}'`,
    '  destination:',
    '    server: https://kubernetes.default.svc',
    '    namespace: opos',
    '  syncPolicy:',
    '    automated:',
    '      prune: true',
    '      selfHeal: true',
    '',
  ].join('\n')
  return markAttempt(application, attempt)
}

const COMMIT_MARK = '        opos.land/commit: '
const ATTEMPT_MARK = '        opos.land/attempt: '

/**
 * The application's YAML `text` with the run `attempt` of a release started by hand under the
 * commit it names, in place of an earlier one; unmarked for ci's release, whose `attempt` is empty.
 * Argo CD's auto-sync tries a commit it failed to sync again only once the source changes, so a
 * release started by hand, which follows a fix outside the commit such as an applied unit, names its
 * run: Argo CD tries again, and every pod rolls out.
 */
export function markAttempt(text, attempt) {
  if (!SETTINGS.ATTEMPT.test(attempt)) throw new Error(`ATTEMPT cannot be '${attempt}'`)
  if (attempt === '') return text
  const lines = text.split('\n').filter((line) => !line.startsWith(ATTEMPT_MARK))
  const at = lines.findIndex((line) => line.startsWith(COMMIT_MARK))
  if (at === -1) throw new Error('the application names no commit to mark the attempt under')
  lines.splice(at + 1, 0, `${ATTEMPT_MARK}'${attempt}'`)
  return lines.join('\n')
}

/**
 * Prints the application of the release `env` names, or with `mark` in `args` the application of
 * `input` marked with its ATTEMPT, as the generator printed it; 1 with the reason when it cannot.
 */
export function main(env, out = console.log, error = console.error, args = [], input = '') {
  try {
    // console.log ends what it prints with the line break the generator's output ends with
    out(
      args[0] === 'mark'
        ? markAttempt(input.replace(/\n$/, ''), env.ATTEMPT ?? '')
        : releaseApplication(env),
    )
    return 0
  } catch (refusal) {
    error(refusal.message)
    return 1
  }
}

/* node:coverage ignore next 10 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  process.exitCode = main(
    process.env,
    undefined,
    undefined,
    args,
    args[0] === 'mark' ? readFileSync(0, 'utf8') : '',
  )
}
