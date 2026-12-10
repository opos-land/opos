// The compose file of the local stack runs the bucket and the image server beside Supabase's, and
// the database steps of a deployment, in infra/docker/tools.sh, run the seed where the deployment
// seeds, as Dev's does (infra/k8s/overlays/dev).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const local = readFileSync(new URL('../infra/local/compose.yaml', import.meta.url), 'utf8')

/** The variables of each service's `environment`, read by indentation from `services`. */
export function environments(text) {
  const services = {}
  let inServices = false
  let service = null
  let inEnvironment = false
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) {
      inServices = /^services:\s*$/.test(line)
      service = null
      inEnvironment = false
      continue
    }
    if (!inServices) continue
    const serviceName = /^ {2}([\w-]+):\s*$/.exec(line)
    if (serviceName) {
      service = serviceName[1]
      services[service] = []
      inEnvironment = false
      continue
    }
    if (service === null) continue
    if (/^ {4}environment:\s*$/.test(line)) {
      inEnvironment = true
      continue
    }
    if (/^ {4}\S/.test(line)) inEnvironment = false
    const variable = /^ {6}([A-Z][A-Z0-9_]*):/.exec(line)
    if (inEnvironment && variable) services[service].push(variable[1])
  }
  return services
}

/**
 * Runs the tools' entrypoint with pnpm, touch and sleep replaced by fakes that log their call, the
 * pnpm script named `fail` failing; returns the exit status and the calls in order.
 */
function runTools({ seed, fail, args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tools-'))
  const log = join(dir, 'log')
  for (const name of ['pnpm', 'touch', 'sleep']) {
    const fake = join(dir, name)
    writeFileSync(
      fake,
      `#!/bin/sh\necho "${name} $*" >> "$LOG"\n[ "${name} $*" != "pnpm run $FAIL" ]\n`,
    )
    chmodSync(fake, 0o755)
  }
  const env = { PATH: `${dir}:${process.env.PATH}`, LOG: log, FAIL: fail ?? '' }
  if (seed !== undefined) env.OPOS_SEED = seed
  const { status } = spawnSync('sh', [fileURLToPath(TOOLS), ...args], { env })
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  rmSync(dir, { recursive: true })
  return { status, calls }
}

const TOOLS = new URL('../infra/docker/tools.sh', import.meta.url)
const STEPS = ['pnpm run db:roles', 'pnpm run db:migrate', 'pnpm run db:verify']
const READY = ['touch /tmp/ready', 'sleep infinity']

describe('the database steps of a deployment', () => {
  it('runs the roles, the migrations and the verification, then is ready', () => {
    assert.deepEqual(runTools({ seed: 'false' }), { status: 0, calls: [...STEPS, ...READY] })
  })

  it('seeds after the verification and before it is ready, when the deployment seeds', () => {
    assert.deepEqual(runTools({ seed: 'true' }), {
      status: 0,
      calls: [...STEPS, 'pnpm run db:seed', ...READY],
    })
  })

  it('seeds nothing where the switch is not set', () => {
    assert.deepEqual(runTools(), { status: 0, calls: [...STEPS, ...READY] })
  })

  it('refuses a switch that is neither true nor false', () => {
    const { status, calls } = runTools({ seed: 'yes' })
    assert.notEqual(status, 0)
    assert.deepEqual(calls, [])
  })

  // Production runs the steps as a hook of its release, a Job that must end
  // (docs/specs/0020-production-deployment.md, W4).
  it('ends after the steps, without getting ready, when run once', () => {
    assert.deepEqual(runTools({ seed: 'false', args: ['once'] }), { status: 0, calls: STEPS })
  })

  it('fails a run once at the first failed step', () => {
    const { status, calls } = runTools({ args: ['once'], fail: 'db:migrate' })
    assert.notEqual(status, 0)
    assert.deepEqual(calls, ['pnpm run db:roles', 'pnpm run db:migrate'])
  })

  it('refuses an argument other than once', () => {
    const { status, calls } = runTools({ args: ['twice'] })
    assert.notEqual(status, 0)
    assert.deepEqual(calls, [])
  })

  it('never gets ready once a step failed, the seed included', () => {
    for (const fail of ['db:migrate', 'db:seed']) {
      const { status, calls } = runTools({ seed: 'true', fail })
      assert.notEqual(status, 0, fail)
      assert.equal(calls.at(-1), `pnpm run ${fail}`, fail)
    }
  })
})

/** Every `- '<address>:<port>:<port>'` a service publishes under `ports`. */
const published = (text) =>
  [...text.matchAll(/^ {6}- '([^']*)'\s*$/gm)]
    .map((match) => match[1])
    .filter((p) => p.includes(':'))

describe('the compose file of the local stack', () => {
  const services = environments(local)

  it('runs the bucket and the image server, each image pinned by its digest', () => {
    assert.deepEqual(Object.keys(services).sort(), ['imgproxy', 's3'])
    const images = [...local.matchAll(/^ {4}image: (\S+)$/gm)].map((match) => match[1])
    assert.equal(images.length, 2)
    for (const image of images) assert.match(image, /^[\w./-]+:v[\d.]+@sha256:[0-9a-f]{64}$/)
  })

  // The local stack publishes on every interface unless told otherwise (docs/ARCHITECTURE.md,
  // Tooling and versions): these two publish on the loopback address alone.
  it('publishes each port on 127.0.0.1 alone', () => {
    const ports = published(local)
    assert.equal(ports.length, 2)
    for (const port of ports) assert.match(port, /^127\.0\.0\.1:/)
  })

  it('gives the bucket key to the gateway alone and the signing key to imgproxy alone', () => {
    assert.ok(services.s3.includes('ROOT_SECRET_ACCESS_KEY'))
    assert.deepEqual(
      services.imgproxy.filter((variable) => /SECRET|ACCESS_KEY/.test(variable)),
      [],
    )
    assert.ok(services.imgproxy.includes('IMGPROXY_KEY'))
    assert.ok(!services.s3.includes('IMGPROXY_KEY'))
  })

  it('lets imgproxy read the bucket alone and keep no copyright field', () => {
    assert.match(
      local,
      /IMGPROXY_ALLOWED_SOURCES: \$\{IMGPROXY_BUCKET_ENDPOINT:\?\}\/\$\{S3_BUCKET:\?\}\//,
    )
    assert.match(local, /IMGPROXY_KEEP_COPYRIGHT: 'false'/)
    assert.match(local, /IMGPROXY_STRIP_METADATA: 'true'/)
  })
})
