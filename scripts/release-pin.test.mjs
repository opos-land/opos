import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse, parseAllDocuments } from 'yaml'
import { IMAGES, main, releaseApplication } from './release-pin.mjs'

const COMMIT = '0123456789abcdef0123456789abcdef01234567'
const ENV = {
  COMMIT,
  REGISTRY: 'rg.fr-par.scw.cloud/opos-production',
  REPOSITORY: 'opos-land/opos',
}

describe('releaseApplication', () => {
  // docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md: the manifests and the images Argo CD deploys come from one commit
  it('deploys the overlay and every image at the released commit', () => {
    const application = parse(releaseApplication(ENV))

    assert.equal(application.kind, 'Application')
    assert.deepEqual(application.metadata, { name: 'opos', namespace: 'argocd' })
    const { source, destination, syncPolicy } = application.spec
    assert.equal(source.repoURL, 'https://github.com/opos-land/opos')
    assert.equal(source.targetRevision, COMMIT)
    assert.equal(source.path, 'infra/k8s/overlays/production')
    assert.deepEqual(
      source.kustomize.images,
      IMAGES.map((name) => `${name}=rg.fr-par.scw.cloud/opos-production/${name}:${COMMIT}`),
    )
    assert.deepEqual(source.kustomize.commonAnnotations, { 'opos.land/commit': COMMIT })
    assert.deepEqual(destination, { server: 'https://kubernetes.default.svc', namespace: 'opos' })
    assert.deepEqual(syncPolicy.automated, { prune: true, selfHeal: true })
  })

  // docs/adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md: the project
  // that admits OPOS's namespace and its kinds alone, which the cluster-config unit makes
  it("deploys in OPOS's project, never in Argo CD's default one", () => {
    const application = parse(releaseApplication(ENV))
    assert.equal(application.spec.project, 'opos')
    const project = parse(
      readFileSync(
        fileURLToPath(
          new URL('../infra/modules/cluster-config/projects/opos.yaml', import.meta.url),
        ),
        'utf8',
      ),
    )
    assert.equal(project.metadata.name, application.spec.project)
  })

  it('names every image the manifests run, and only those', () => {
    const base = fileURLToPath(new URL('../infra/k8s/base/', import.meta.url))
    const images = new Set(
      readdirSync(base)
        .filter((name) => name.endsWith('.yaml'))
        .flatMap((name) => parseAllDocuments(readFileSync(join(base, name), 'utf8')))
        .map((doc) => doc.toJSON())
        .flatMap((resource) => {
          const pod =
            resource?.kind === 'CronJob'
              ? resource.spec.jobTemplate.spec.template
              : resource?.spec?.template
          return pod ? pod.spec.containers.map((container) => container.image) : []
        })
        .filter((image) => image.startsWith('opos-')),
    )
    assert.deepEqual([...IMAGES].sort(), [...images].sort())
  })

  it('refuses a commit, a registry or a repository it cannot name', () => {
    for (const [name, value] of [
      ['COMMIT', 'main'],
      ['COMMIT', COMMIT.slice(1)],
      ['REGISTRY', 'docker.io/opos'],
      ['REGISTRY', 'rg.fr-par.scw.cloud/opos production'],
      ['REPOSITORY', 'opos'],
      ['REPOSITORY', undefined],
    ]) {
      assert.throws(() => releaseApplication({ ...ENV, [name]: value }), new RegExp(name), name)
    }
  })
})

describe('main', () => {
  it('prints the application of the release', () => {
    const out = []
    assert.equal(
      main(ENV, (line) => out.push(line)),
      0,
    )
    assert.equal(out.join('\n'), releaseApplication(ENV))
  })

  it('fails with the reason on a setting it refuses', () => {
    const errors = []
    assert.equal(
      main(
        { ...ENV, COMMIT: 'main' },
        () => {},
        (line) => errors.push(line),
      ),
      1,
    )
    assert.match(errors.join('\n'), /COMMIT/)
  })
})
