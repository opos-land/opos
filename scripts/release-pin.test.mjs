import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse, parseAllDocuments } from 'yaml'
import { ENVIRONMENTS, IMAGES, main, markAttempt, releaseApplication } from './release-pin.mjs'

const COMMIT = '0123456789abcdef0123456789abcdef01234567'
const ENV = {
  ENVIRONMENT: 'production',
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

  it("deploys Dev's overlay from Dev's registry, and names the branch it releases", () => {
    const text = releaseApplication({
      ...ENV,
      ENVIRONMENT: 'dev',
      REGISTRY: 'rg.fr-par.scw.cloud/opos-dev',
    })
    const { source } = parse(text).spec
    assert.equal(source.path, 'infra/k8s/overlays/dev')
    assert.equal(
      source.kustomize.images[0],
      `opos-api=rg.fr-par.scw.cloud/opos-dev/opos-api:${COMMIT}`,
    )
    assert.match(text, new RegExp(`^# The release of dev: the commit ${COMMIT} of develop,`))
    assert.match(releaseApplication(ENV), /^# The release of production: the commit \S+ of main,/)
  })

  it('names an environment only where an overlay of it stands', () => {
    for (const name of Object.keys(ENVIRONMENTS)) {
      const kustomization = new URL(
        `../infra/k8s/overlays/${name}/kustomization.yaml`,
        import.meta.url,
      )
      assert.ok(readFileSync(fileURLToPath(kustomization), 'utf8'), name)
    }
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

  // Argo CD's auto-sync tries a commit it failed to sync again only once the application's source
  // changes: the run of a release started by hand changes it, with the same manifests and images
  it('marks the source with the run of a release started by hand, and nothing else', () => {
    const plain = parse(releaseApplication(ENV)).spec.source
    const again = parse(releaseApplication({ ...ENV, ATTEMPT: '51084990188-1' })).spec.source

    assert.deepEqual(again.kustomize.commonAnnotations, {
      'opos.land/commit': COMMIT,
      'opos.land/attempt': '51084990188-1',
    })
    assert.notDeepEqual(again, plain)
    assert.deepEqual(
      { ...again, kustomize: { ...again.kustomize, commonAnnotations: undefined } },
      { ...plain, kustomize: { ...plain.kustomize, commonAnnotations: undefined } },
    )
    for (const empty of [undefined, '']) {
      assert.deepEqual(parse(releaseApplication({ ...ENV, ATTEMPT: empty })).spec.source, plain)
    }
  })

  it('refuses an environment, a commit, a registry, a repository or a run it cannot name', () => {
    for (const [name, value] of [
      ['ENVIRONMENT', 'staging'],
      ['ENVIRONMENT', 'constructor'],
      ['ENVIRONMENT', undefined],
      ['COMMIT', 'main'],
      ['COMMIT', COMMIT.slice(1)],
      ['REGISTRY', 'docker.io/opos'],
      ['REGISTRY', 'rg.fr-par.scw.cloud/opos production'],
      ['REPOSITORY', 'opos'],
      ['REPOSITORY', undefined],
      ['ATTEMPT', '51084990188'],
      ['ATTEMPT', "1'"],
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

  // A rollback writes the application with the generator of the commit it returns to, which may
  // predate the mark: the release's own copy of this script marks what that generator printed
  it('marks an application read from its input, as console.log prints it once more', () => {
    const generated = `${releaseApplication(ENV)}\n`
    const out = []
    assert.equal(
      main({ ATTEMPT: '7-2' }, (line) => out.push(line), undefined, ['mark'], generated),
      0,
    )
    assert.equal(`${out.join('\n')}\n`, `${releaseApplication({ ...ENV, ATTEMPT: '7-2' })}\n`)

    const unmarked = []
    main({}, (line) => unmarked.push(line), undefined, ['mark'], generated)
    assert.equal(`${unmarked.join('\n')}\n`, generated)
  })

  it('fails with the reason on a run it refuses to mark', () => {
    const errors = []
    const generated = releaseApplication(ENV)
    assert.equal(
      main(
        { ATTEMPT: '7' },
        () => {},
        (line) => errors.push(line),
        ['mark'],
        generated,
      ),
      1,
    )
    assert.match(errors.join('\n'), /ATTEMPT/)
  })

  // The release copies the script out of its own commit and runs it beside a rollback's checkout,
  // where no dependency of this one is installed
  it('imports nothing but what Node holds', () => {
    const source = readFileSync(
      fileURLToPath(new URL('./release-pin.mjs', import.meta.url)),
      'utf8',
    )
    const imports = [...source.matchAll(/^import .* from '([^']+)'$/gm)].map(([, name]) => name)
    assert.ok(imports.length > 0)
    for (const name of imports) assert.match(name, /^node:/, name)
  })
})

describe('markAttempt', () => {
  const generated = releaseApplication(ENV)

  it('marks the source right under the commit, and marks it anew over an earlier mark', () => {
    const marked = markAttempt(generated, '7-1')
    assert.equal(marked, releaseApplication({ ...ENV, ATTEMPT: '7-1' }))
    assert.equal(markAttempt(marked, '7-2'), releaseApplication({ ...ENV, ATTEMPT: '7-2' }))
    assert.equal(markAttempt(marked, '7-1'), marked)
  })

  it('leaves an application unmarked for a release of ci', () => {
    assert.equal(markAttempt(generated, ''), generated)
  })

  it('refuses a run it cannot name, and an application that names no commit', () => {
    assert.throws(() => markAttempt(generated, '7'), /ATTEMPT/)
    assert.throws(() => markAttempt(generated, "7-1'"), /ATTEMPT/)
    assert.throws(
      () => markAttempt(generated.replace(/^ +opos\.land\/commit: .*\n/m, ''), '7-1'),
      /names no commit/,
    )
  })
})
