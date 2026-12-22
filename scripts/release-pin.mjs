// The application of a release of an environment, which CI's release job writes into its branch
// release/<environment> and the environment's Argo CD deploys
// (docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md,
// docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md): the
// environment's overlay at the released commit, every image of the release from the registry at
// that commit, and the commit on every pod, which the API and the frontends name in X-Opos-Commit.
// Reads ENVIRONMENT, COMMIT, REGISTRY, REPOSITORY and, for a release started by hand, ATTEMPT from
// the environment and prints the file.
//
//   ENVIRONMENT=production COMMIT=<sha> REGISTRY=rg.fr-par.scw.cloud/<namespace> \
//     REPOSITORY=<owner>/<name> [ATTEMPT=<run id>-<run attempt>] node scripts/release-pin.mjs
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
  return [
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
    // Argo CD's auto-sync tries a commit it failed to sync again only once the source changes, so
    // a release started by hand, which follows a fix outside the commit such as an applied unit,
    // names its run: Argo CD tries again, and every pod rolls out
    ...(attempt ? [`        opos.land/attempt: '${attempt}'`] : []),
    '  destination:',
    '    server: https://kubernetes.default.svc',
    '    namespace: opos',
    '  syncPolicy:',
    '    automated:',
    '      prune: true',
    '      selfHeal: true',
    '',
  ].join('\n')
}

/** Prints the application of the release `env` names; 1 with the reason when it cannot. */
export function main(env, out = console.log, error = console.error) {
  try {
    out(releaseApplication(env))
    return 0
  } catch (refusal) {
    error(refusal.message)
    return 1
  }
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.env)
}
