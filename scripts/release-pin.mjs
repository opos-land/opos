// The application of a release of production, which CI's release job writes into the branch
// release/production and Argo CD deploys
// (docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md):
// production's overlay at the released commit, every image of the release from the registry at
// that commit, and the commit on every pod, which the API and the frontends name in X-Opos-Commit.
// Reads COMMIT, REGISTRY and REPOSITORY from the environment and prints the file.
//
//   COMMIT=<sha> REGISTRY=rg.fr-par.scw.cloud/<namespace> REPOSITORY=<owner>/<name> node scripts/release-pin.mjs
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
]

const SETTINGS = {
  COMMIT: /^[0-9a-f]{40}$/,
  // A namespace of Scaleway's Container Registry
  REGISTRY: /^rg\.[a-z]+-[a-z]+\.scw\.cloud\/[a-z0-9][a-z0-9-]*$/,
  REPOSITORY: /^[\w.-]+\/[\w.-]+$/,
}

/** The application's YAML for the settings of `env`; throws on one it cannot name. */
export function releaseApplication(env) {
  for (const [name, pattern] of Object.entries(SETTINGS)) {
    if (!pattern.test(env[name] ?? ''))
      throw new Error(`${name} is not a ${name.toLowerCase()}: '${env[name] ?? ''}'`)
  }
  const { COMMIT: commit, REGISTRY: registry, REPOSITORY: repository } = env
  const images = IMAGES.map((name) => `        - ${name}=${registry}/${name}:${commit}`)
  return [
    `# The release of production: the commit ${commit} of main, written by CI's release job.`,
    '# A rollback writes an earlier released commit here, through the release-production workflow.',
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
    '    path: infra/k8s/overlays/production',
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
