import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fillEnvFile, initStack, nodeExec, nodeFs } from './stack-init.mjs'

const ROOT = '/repo'
const at = (path) => `${ROOT}/${path}`

const TEMPLATES = {
  'supabase/.env.example':
    '# hook\nSEND_EMAIL_HOOK_SECRET=\nSITE_URL=http://opos.localhost:5174\nGOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\n',
  'apps/api/.env.example': [
    'OPOS_ENV=',
    'SEND_EMAIL_HOOK_SECRET=',
    'INVITE_SECRET=',
    'PAYMENT_CREDENTIALS_KEY=',
    'DATABASE_URL=',
    'DATABASE_GLOBAL_URL=',
    'DATABASE_ADMIN_URL=',
    'DATABASE_MIGRATION_URL=',
    'SUPABASE_URL=',
    'SUPABASE_SECRET_KEY=',
    'PANEL_URL=http://panel.opos.localhost:5173',
    'S3_ENDPOINT=',
    'S3_REGION=local',
    'S3_BUCKET=opos',
    'S3_ACCESS_KEY_ID=',
    'S3_SECRET_ACCESS_KEY=',
    'IMGPROXY_URL=',
    'IMGPROXY_KEY=',
    'IMGPROXY_SALT=',
    'IMGPROXY_BUCKET_ENDPOINT=http://s3:7070',
    'GOOGLE_CLIENT_ID=',
    'GOOGLE_CLIENT_SECRET=',
    '',
  ].join('\n'),
  'packages/db/.env.example': [
    'OPOS_ENV=',
    'OPOS_APP_PASSWORD=',
    'OPOS_APP_GLOBAL_PASSWORD=',
    'OPOS_ADMIN_PASSWORD=',
    'PAYMENT_CREDENTIALS_KEY=',
    'DATABASE_MIGRATION_URL=',
    'SUPABASE_URL=',
    'SUPABASE_SECRET_KEY=',
    'S3_ENDPOINT=',
    'S3_REGION=local',
    'S3_BUCKET=opos',
    'S3_ACCESS_KEY_ID=',
    'S3_SECRET_ACCESS_KEY=',
    '',
  ].join('\n'),
  'apps/panel/.env.example':
    'VITE_API_URL=http://api.opos.localhost:3001\nVITE_PORTAL_URL=http://opos.localhost:5174\n',
  'apps/portal/.env.example':
    'VITE_API_URL=http://api.opos.localhost:3001\nVITE_PANEL_URL=http://panel.opos.localhost:5173\n',
  'apps/admin/.env.example': 'VITE_API_URL=http://api.opos.localhost:3001\n',
}

// What `supabase status -o env` prints: a warning line, then KEY="value" lines.
const STATUS = [
  'WARN: INBUCKET_URL is deprecated and will be removed in v3, use MAILPIT_URL instead.',
  'API_URL="http://127.0.0.1:54321"',
  'DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"',
  'SECRET_KEY="sb_secret_local"',
  'PUBLISHABLE_KEY="sb_publishable_local"',
  '',
].join('\n')

const SIGNING_KEYS = 'supabase/signing_keys.json'
const STORAGE_UP =
  'docker compose -p opos-local --env-file apps/api/.env -f infra/local/compose.yaml up -d --wait'
const GEN_KEY = 'supabase gen signing-key --algorithm ES256 --append'
const KEY = '[{"kid":"local","alg":"ES256"}]\n'

/** In-memory files and a recorded list of events, for `initStack`. */
function setup({ env = {}, files = {}, status = STATUS, templates = TEMPLATES } = {}) {
  const store = new Map(
    Object.entries({ ...templates, ...files }).map(([path, text]) => [at(path), text]),
  )
  const events = []
  const snapshots = {}
  const fs = {
    exists: (path) => store.has(path),
    read: (path) => {
      assert.ok(store.has(path), `read of a missing file ${path}`)
      return store.get(path)
    },
    write: (path, text) => {
      events.push(`write ${path.slice(ROOT.length + 1)}`)
      store.set(path, text)
    },
  }
  const exec = async (file, args, options) => {
    const line = [file, ...args].join(' ')
    events.push(`exec ${line}`)
    snapshots[line] = { files: new Map(store), options }
    // The CLI appends to the file its config names, and refuses when that file is missing.
    if (line === GEN_KEY) {
      assert.ok(store.has(at(SIGNING_KEYS)), 'gen signing-key needs the keys file')
      store.set(at(SIGNING_KEYS), KEY)
    }
    return line === 'supabase status -o env' ? status : ''
  }
  const warnings = []
  const warn = (line) => {
    events.push(`warn ${line}`)
    warnings.push(line)
  }
  const run = () => initStack({ exec, fs, env, root: ROOT, warn })
  const text = (path) => store.get(at(path))
  const value = (path, key) => new RegExp(`^${key}=(.*)$`, 'm').exec(text(path))?.[1]
  return { run, store, events, snapshots, text, value, warnings }
}

test('fillEnvFile keeps a value already set and fills an empty one', () => {
  assert.equal(fillEnvFile('A=\nB=x\n', 'A=kept\n', { A: 'new', B: 'y' }), 'A=kept\nB=x\n')
  assert.equal(fillEnvFile('A=\nB=\n', '', { A: 'new' }), 'A=new\nB=\n')
})

test('fillEnvFile keeps the comments, the blank lines and the order of the template', () => {
  const template = '# the key\nA=\n\n# the next\nB=1\n'
  assert.equal(fillEnvFile(template, '', { A: 'a' }), '# the key\nA=a\n\n# the next\nB=1\n')
})

test('fillEnvFile fills an empty value of a CRLF file and keeps its line endings', () => {
  assert.equal(
    fillEnvFile('A=\r\nB=\r\n', 'A=\r\n# note\r\nB=\r\n', { A: 'a', B: 'b' }),
    'A=a\r\n# note\r\nB=b\r\n',
  )
  assert.equal(fillEnvFile('A=\r\n', 'A= # mine\r\n', { A: 'a' }), 'A=a # mine\r\n')
  assert.equal(fillEnvFile('A=\r\n', '', { A: 'a' }), 'A=a\r\n')
  assert.equal(
    fillEnvFile('A=\r\n# note\r\nB=\r\n', 'A=x\r\n', { B: 'b' }),
    'A=x\r\n# note\r\nB=b\r\n',
  )
})

test('fillEnvFile ignores a value for a key the template does not name', () => {
  assert.equal(fillEnvFile('A=\n', '', { Z: 'z' }), 'A=\n')
})

test('fillEnvFile fills a quoted empty value and keeps a set value as written', () => {
  assert.equal(fillEnvFile('A=\nB=\n', 'A=""\nB="x y"\n', { A: 'a', B: 'b' }), 'A=a\nB="x y"\n')
})

test('fillEnvFile fills an empty value that has a comment after it, and keeps the comment', () => {
  assert.equal(fillEnvFile('A=\n', 'A= # mine\n', { A: 'a' }), 'A=a # mine\n')
})

test('fillEnvFile leaves every byte of an existing file that has nothing to fill', () => {
  const existing = [
    '# LEGACY=abc',
    'A=1',
    'export MINE=2',
    '  INDENTED=3',
    'MULTI="line1',
    'line2"',
    '',
    '# trailing note',
    '',
  ].join('\n')
  assert.equal(fillEnvFile('A=\n', existing, { A: 'x' }), existing)
  assert.equal(fillEnvFile('A=\nMINE=\nINDENTED=\nMULTI=\n', existing, { MINE: 'z' }), existing)
})

test('fillEnvFile does not overwrite a set value written with export or indentation', () => {
  assert.equal(fillEnvFile('A=\n', 'export A=mine\n', { A: 'gen' }), 'export A=mine\n')
  assert.equal(fillEnvFile('A=\n', '  A=mine\n', { A: 'gen' }), '  A=mine\n')
})

test('fillEnvFile fills an empty export line in place', () => {
  assert.equal(fillEnvFile('A=\n', '# note\nexport A=\n', { A: 'gen' }), '# note\nexport A=gen\n')
})

test('fillEnvFile does not cut a multi-line value, and fills the key after it', () => {
  const existing = 'A="line1\nline2"\nB=\n'
  assert.equal(fillEnvFile('A=\nB=\n', existing, { A: 'g', B: 'b' }), 'A="line1\nline2"\nB=b\n')
})

test('fillEnvFile appends a template key the file lacks, with the template comment', () => {
  assert.equal(fillEnvFile('# the b\nB=x\n', 'A=1', {}), 'A=1\n# the b\nB=x\n')
  assert.equal(fillEnvFile('# the b\nB=\n', 'A=1\n', { B: 'y' }), 'A=1\n# the b\nB=y\n')
})

test('fillEnvFile takes the template value for an empty key when the template sets one', () => {
  assert.equal(fillEnvFile('A=http://x\n', 'A=\n', { A: 'gen' }), 'A=http://x\n')
})

test('fillEnvFile gives the same bytes when run again on its own output', () => {
  const template = '# one\nA=\n\n# two\nB=\nC=x\n'
  const once = fillEnvFile(template, 'MINE=1\nB=""\n', { A: 'a', B: 'b' })
  assert.equal(fillEnvFile(template, once, { A: 'other', B: 'other' }), once)
})

test('initStack refuses OPOS_ENV dev or production and touches nothing', async () => {
  for (const OPOS_ENV of ['dev', 'production']) {
    const ctx = setup({ env: { OPOS_ENV } })
    await assert.rejects(ctx.run(), /local/)
    assert.deepEqual(ctx.events, [])
  }
})

test('initStack runs where OPOS_ENV is local or unset', async () => {
  await setup({ env: { OPOS_ENV: 'local' } }).run()
  await setup({ env: {} }).run()
})

test('initStack names the file a missing template would have been', async () => {
  const templates = { ...TEMPLATES }
  delete templates['supabase/.env.example']
  await assert.rejects(setup({ templates }).run(), /supabase\/\.env\.example/)
})

test('initStack writes every .env from its template with OPOS_ENV local', async () => {
  const ctx = setup()
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'OPOS_ENV'), 'local')
  assert.equal(ctx.value('packages/db/.env', 'OPOS_ENV'), 'local')
  assert.equal(ctx.value('apps/api/.env', 'PANEL_URL'), 'http://panel.opos.localhost:5173')
  assert.equal(ctx.text('apps/panel/.env'), TEMPLATES['apps/panel/.env.example'])
  assert.equal(ctx.text('apps/portal/.env'), TEMPLATES['apps/portal/.env.example'])
  assert.equal(ctx.text('apps/admin/.env'), TEMPLATES['apps/admin/.env.example'])
  assert.equal(ctx.value('supabase/.env', 'SITE_URL'), 'http://opos.localhost:5174')
})

test('initStack writes the same hook secret to supabase and the API', async () => {
  const ctx = setup()
  await ctx.run()
  const secret = ctx.value('supabase/.env', 'SEND_EMAIL_HOOK_SECRET')
  assert.match(secret, /^v1,whsec_[A-Za-z0-9+/]{43}=$/)
  assert.equal(Buffer.from(secret.slice('v1,whsec_'.length), 'base64').length, 32)
  assert.equal(ctx.value('apps/api/.env', 'SEND_EMAIL_HOOK_SECRET'), secret)
})

test('initStack gives supabase the hook secret the API already holds', async () => {
  const kept = `v1,whsec_${Buffer.alloc(32, 7).toString('base64')}`
  const ctx = setup({ files: { 'apps/api/.env': `SEND_EMAIL_HOOK_SECRET=${kept}\n` } })
  await ctx.run()
  assert.equal(ctx.value('supabase/.env', 'SEND_EMAIL_HOOK_SECRET'), kept)
  assert.equal(ctx.value('apps/api/.env', 'SEND_EMAIL_HOOK_SECRET'), kept)
})

test('initStack gives the API the hook secret supabase already holds', async () => {
  const kept = `v1,whsec_${Buffer.alloc(32, 9).toString('base64')}`
  const ctx = setup({ files: { 'supabase/.env': `SEND_EMAIL_HOOK_SECRET=${kept}\n` } })
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'SEND_EMAIL_HOOK_SECRET'), kept)
})

test('initStack gives the API the personal Google client supabase holds', async () => {
  const ctx = setup({
    files: {
      'supabase/.env':
        'GOOGLE_CLIENT_ID=mine.apps.googleusercontent.com\nGOOGLE_CLIENT_SECRET=s3\n',
    },
  })
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'GOOGLE_CLIENT_ID'), 'mine.apps.googleusercontent.com')
  assert.equal(ctx.value('apps/api/.env', 'GOOGLE_CLIENT_SECRET'), 's3')
})

test('initStack gives supabase the personal Google client the API holds', async () => {
  const ctx = setup({
    files: {
      'apps/api/.env':
        'GOOGLE_CLIENT_ID=mine.apps.googleusercontent.com\nGOOGLE_CLIENT_SECRET=s3\n',
    },
  })
  await ctx.run()
  assert.equal(ctx.value('supabase/.env', 'GOOGLE_CLIENT_ID'), 'mine.apps.googleusercontent.com')
  assert.equal(ctx.value('supabase/.env', 'GOOGLE_CLIENT_SECRET'), 's3')
})

test('initStack draws no Google client, and leaves both files without one', async () => {
  const ctx = setup()
  await ctx.run()
  for (const file of ['supabase/.env', 'apps/api/.env']) {
    assert.equal(ctx.value(file, 'GOOGLE_CLIENT_ID'), '')
    assert.equal(ctx.value(file, 'GOOGLE_CLIENT_SECRET'), '')
  }
})

test('initStack refuses two Google clients, naming no value', async () => {
  const ctx = setup({
    files: {
      'supabase/.env': 'GOOGLE_CLIENT_ID=one.apps.googleusercontent.com\n',
      'apps/api/.env': 'GOOGLE_CLIENT_ID=two.apps.googleusercontent.com\n',
    },
  })
  await assert.rejects(ctx.run(), (error) => {
    assert.match(
      error.message,
      /GOOGLE_CLIENT_ID differs between supabase\/\.env and apps\/api\/\.env/,
    )
    assert.doesNotMatch(error.message, /one\.apps|two\.apps/)
    return true
  })
})

test('initStack gives the API and the seed one key for the payment credentials, and keeps it', async () => {
  const ctx = setup()
  await ctx.run()
  const key = ctx.value('apps/api/.env', 'PAYMENT_CREDENTIALS_KEY')
  assert.match(key, /^[0-9a-f]{64}$/)
  // The seed seals the demo account's credentials with the key the API opens them with.
  assert.equal(ctx.value('packages/db/.env', 'PAYMENT_CREDENTIALS_KEY'), key)
  assert.notEqual(key, ctx.value('apps/api/.env', 'INVITE_SECRET'))

  // A checkout that lost one of the two files takes the key from the other.
  const kept = setup({ files: { 'packages/db/.env': 'PAYMENT_CREDENTIALS_KEY=mine\n' } })
  await kept.run()
  assert.equal(kept.value('apps/api/.env', 'PAYMENT_CREDENTIALS_KEY'), 'mine')
  assert.equal(kept.value('packages/db/.env', 'PAYMENT_CREDENTIALS_KEY'), 'mine')
})

test('initStack generates distinct secrets and builds the database URLs from the passwords', async () => {
  const ctx = setup()
  await ctx.run()
  const invite = ctx.value('apps/api/.env', 'INVITE_SECRET')
  const app = ctx.value('packages/db/.env', 'OPOS_APP_PASSWORD')
  const global = ctx.value('packages/db/.env', 'OPOS_APP_GLOBAL_PASSWORD')
  const admin = ctx.value('packages/db/.env', 'OPOS_ADMIN_PASSWORD')
  for (const secret of [invite, app, global, admin]) assert.match(secret, /^[0-9a-f]{64}$/)
  assert.equal(new Set([invite, app, global, admin]).size, 4)
  assert.equal(
    ctx.value('apps/api/.env', 'DATABASE_URL'),
    `postgres://opos_app:${app}@127.0.0.1:54322/postgres`,
  )
  assert.equal(
    ctx.value('apps/api/.env', 'DATABASE_GLOBAL_URL'),
    `postgres://opos_app_global:${global}@127.0.0.1:54322/postgres`,
  )
  assert.equal(
    ctx.value('apps/api/.env', 'DATABASE_ADMIN_URL'),
    `postgres://opos_admin:${admin}@127.0.0.1:54322/postgres`,
  )
})

test('initStack builds the database URLs on the port the developer moved the database to', async () => {
  const ctx = setup({ env: { SUPABASE_DB_PORT: '25432' } })
  await ctx.run()
  assert.match(ctx.value('apps/api/.env', 'DATABASE_URL'), /@127\.0\.0\.1:25432\/postgres$/)
})

test('initStack builds the database URLs from passwords already in packages/db/.env', async () => {
  const ctx = setup({
    files: { 'packages/db/.env': 'OPOS_APP_PASSWORD=aa\nOPOS_APP_GLOBAL_PASSWORD=bb\n' },
  })
  await ctx.run()
  assert.equal(ctx.value('packages/db/.env', 'OPOS_APP_PASSWORD'), 'aa')
  assert.equal(
    ctx.value('apps/api/.env', 'DATABASE_URL'),
    'postgres://opos_app:aa@127.0.0.1:54322/postgres',
  )
  assert.equal(
    ctx.value('apps/api/.env', 'DATABASE_GLOBAL_URL'),
    'postgres://opos_app_global:bb@127.0.0.1:54322/postgres',
  )
})

test('initStack never overwrites a value already set', async () => {
  const ctx = setup({
    files: { 'apps/api/.env': 'INVITE_SECRET=mine\nSUPABASE_SECRET_KEY=mine\nEXTRA=1\n' },
  })
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'INVITE_SECRET'), 'mine')
  assert.equal(ctx.value('apps/api/.env', 'SUPABASE_SECRET_KEY'), 'mine')
  assert.equal(ctx.value('apps/api/.env', 'EXTRA'), '1')
})

test('initStack runs in order: env files, secrets, signing key, start, status, storage, roles', async () => {
  const ctx = setup()
  await ctx.run()
  assert.deepEqual(
    ctx.events.filter((event) => event.startsWith('exec ')),
    [
      `exec ${GEN_KEY}`,
      'exec supabase start',
      'exec supabase status -o env',
      `exec ${STORAGE_UP}`,
      'exec pnpm db:roles',
    ],
  )
  const gen = ctx.snapshots[GEN_KEY].files
  assert.match(gen.get(at('supabase/.env')), /SEND_EMAIL_HOOK_SECRET=v1,whsec_/)
  assert.match(gen.get(at('packages/db/.env')), /OPOS_APP_PASSWORD=[0-9a-f]{64}/)
  assert.equal(gen.get(at(SIGNING_KEYS)).trim(), '[]')
  const start = ctx.snapshots['supabase start'].files
  assert.match(start.get(at('supabase/.env')), /SEND_EMAIL_HOOK_SECRET=v1,whsec_/)
  assert.match(start.get(at('apps/api/.env')), /INVITE_SECRET=[0-9a-f]{64}/)
  assert.match(start.get(at('packages/db/.env')), /OPOS_APP_PASSWORD=[0-9a-f]{64}/)
  assert.match(start.get(at('apps/api/.env')), /SUPABASE_SECRET_KEY=\n/)
  assert.equal(start.get(at(SIGNING_KEYS)), KEY)
  const status = ctx.snapshots['supabase status -o env'].files
  assert.match(status.get(at('apps/api/.env')), /SUPABASE_SECRET_KEY=\n/)
  assert.ok(
    ctx.events.indexOf('exec supabase start') < ctx.events.lastIndexOf('write apps/api/.env'),
  )
  // db:roles reads what the status gave, so it comes last
  const roles = ctx.snapshots['pnpm db:roles'].files
  assert.match(roles.get(at('packages/db/.env')), /DATABASE_MIGRATION_URL=postgresql:/)
  assert.match(roles.get(at('packages/db/.env')), /OPOS_APP_PASSWORD=[0-9a-f]{64}/)
  assert.equal(ctx.events.at(-1), 'exec pnpm db:roles')
})

test('initStack generates the keys of the bucket and the image server, distinct from each other', async () => {
  const ctx = setup()
  await ctx.run()
  const value = (key) => ctx.value('apps/api/.env', key)
  assert.match(value('S3_ACCESS_KEY_ID'), /^[0-9a-f]{20}$/)
  for (const key of ['S3_SECRET_ACCESS_KEY', 'IMGPROXY_KEY', 'IMGPROXY_SALT']) {
    assert.match(value(key), /^[0-9a-f]{64}$/, key)
  }
  const secrets = ['S3_SECRET_ACCESS_KEY', 'IMGPROXY_KEY', 'IMGPROXY_SALT', 'INVITE_SECRET']
  assert.equal(new Set(secrets.map(value)).size, secrets.length)
  assert.equal(value('S3_BUCKET'), 'opos')
  assert.equal(value('IMGPROXY_BUCKET_ENDPOINT'), 'http://s3:7070')
})

test('initStack keeps the keys of the bucket and the image server already set', async () => {
  const ctx = setup({
    files: {
      'apps/api/.env':
        'S3_ACCESS_KEY_ID=mine\nS3_SECRET_ACCESS_KEY=mine\nIMGPROXY_KEY=ab\nIMGPROXY_SALT=cd\n',
    },
  })
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'S3_ACCESS_KEY_ID'), 'mine')
  assert.equal(ctx.value('apps/api/.env', 'S3_SECRET_ACCESS_KEY'), 'mine')
  assert.equal(ctx.value('apps/api/.env', 'IMGPROXY_KEY'), 'ab')
  assert.equal(ctx.value('apps/api/.env', 'IMGPROXY_SALT'), 'cd')
})

test('initStack gives the seed the bucket of the API, under the same key', async () => {
  const ctx = setup({ env: { OPOS_S3_PORT: '24330' } })
  await ctx.run()
  // The seed puts the demo edition's legal documents where the API reads them.
  for (const key of ['S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
    assert.equal(ctx.value('packages/db/.env', key), ctx.value('apps/api/.env', key), key)
  }
  assert.equal(ctx.value('packages/db/.env', 'S3_ENDPOINT'), 'http://127.0.0.1:24330')
  assert.equal(ctx.value('packages/db/.env', 'S3_BUCKET'), 'opos')
  assert.match(ctx.value('packages/db/.env', 'S3_SECRET_ACCESS_KEY'), /^[0-9a-f]{64}$/)

  // A key the API already holds is the one the seed gets, never a new one.
  const kept = setup({
    files: { 'apps/api/.env': 'S3_ACCESS_KEY_ID=mine\nS3_SECRET_ACCESS_KEY=mine\n' },
  })
  await kept.run()
  assert.equal(kept.value('packages/db/.env', 'S3_ACCESS_KEY_ID'), 'mine')
  assert.equal(kept.value('packages/db/.env', 'S3_SECRET_ACCESS_KEY'), 'mine')
})

test('initStack addresses the bucket and the image server on their ports, moved or not', async () => {
  const ctx = setup()
  await ctx.run()
  assert.equal(ctx.value('apps/api/.env', 'S3_ENDPOINT'), 'http://127.0.0.1:54330')
  assert.equal(ctx.value('apps/api/.env', 'IMGPROXY_URL'), 'http://127.0.0.1:54331')

  const moved = setup({ env: { OPOS_S3_PORT: '24330', OPOS_IMGPROXY_PORT: '24331' } })
  await moved.run()
  assert.equal(moved.value('apps/api/.env', 'S3_ENDPOINT'), 'http://127.0.0.1:24330')
  assert.equal(moved.value('apps/api/.env', 'IMGPROXY_URL'), 'http://127.0.0.1:24331')
})

test('initStack starts the bucket and the image server once apps/api/.env holds their keys', async () => {
  const ctx = setup()
  await ctx.run()
  const api = ctx.snapshots[STORAGE_UP].files.get(at('apps/api/.env'))
  assert.match(api, /^S3_SECRET_ACCESS_KEY=[0-9a-f]{64}$/m)
  assert.match(api, /^IMGPROXY_SALT=[0-9a-f]{64}$/m)
})

test('stack:up, stack:down and stack:reset run the containers stack:init starts', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const compose = STORAGE_UP.replace(/ up -d --wait$/, '')
  assert.equal(scripts['stack:up'], `supabase start && ${STORAGE_UP}`)
  assert.equal(scripts['stack:down'], `${compose} down && supabase stop`)
  assert.equal(
    scripts['stack:reset'],
    `supabase stop --no-backup && ${compose} down --volumes && supabase start && ${STORAGE_UP} && pnpm db:roles`,
  )
})

test('initStack creates the signing key file when it is missing', async () => {
  const ctx = setup()
  await ctx.run()
  assert.equal(ctx.text(SIGNING_KEYS), KEY)
  assert.ok(ctx.events.includes(`write ${SIGNING_KEYS}`))
})

test('initStack keeps a signing key already there', async () => {
  const mine = '[{"kid":"mine"}]\n'
  const ctx = setup({ files: { [SIGNING_KEYS]: mine } })
  await ctx.run()
  assert.equal(ctx.text(SIGNING_KEYS), mine)
  assert.ok(!ctx.events.includes(`exec ${GEN_KEY}`))
  assert.ok(!ctx.events.includes(`write ${SIGNING_KEYS}`))
})

test('initStack generates a key when an earlier run left the file empty', async () => {
  const ctx = setup({ files: { [SIGNING_KEYS]: ' []\n' } })
  await ctx.run()
  assert.equal(ctx.text(SIGNING_KEYS), KEY)
  assert.ok(!ctx.events.includes(`write ${SIGNING_KEYS}`))
})

test('config.toml names the signing key file, which git and prettier never see', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const auth = read('../supabase/config.toml')
    .split('\n[')
    .find((part) => part.startsWith('auth]'))
  assert.match(auth, /^signing_keys_path = "\.\/signing_keys\.json"$/m)
  assert.match(read('../supabase/.gitignore'), /^signing_keys\.json$/m)
  assert.match(read('../.prettierignore'), /^supabase\/signing_keys\.json$/m)
})

test('initStack runs the CLI in the repository root with the caller environment', async () => {
  const ctx = setup({ env: { SUPABASE_DB_PORT: '25432' } })
  await ctx.run()
  for (const { options } of Object.values(ctx.snapshots)) {
    assert.equal(options.cwd, ROOT)
    assert.equal(options.env.SUPABASE_DB_PORT, '25432')
  }
})

test('initStack writes the keys and addresses status reports to the API and packages/db', async () => {
  const ctx = setup()
  await ctx.run()
  for (const file of ['apps/api/.env', 'packages/db/.env']) {
    assert.equal(ctx.value(file, 'SUPABASE_URL'), 'http://127.0.0.1:54321')
    assert.equal(ctx.value(file, 'SUPABASE_SECRET_KEY'), 'sb_secret_local')
    assert.equal(
      ctx.value(file, 'DATABASE_MIGRATION_URL'),
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    )
  }
})

test('initStack stops when status does not report a key it needs', async () => {
  const status = 'API_URL="http://127.0.0.1:54321"\nDB_URL="postgresql://x"\n'
  await assert.rejects(setup({ status }).run(), /SECRET_KEY/)
})

test('initStack never runs supabase link and writes no project id or access token', async () => {
  const ctx = setup({ env: { SUPABASE_PROJECT_ID: 'zzprojectzz', SUPABASE_ACCESS_TOKEN: 'sbp_x' } })
  await ctx.run()
  for (const event of ctx.events) assert.doesNotMatch(event, /\blink\b/)
  for (const [path, text] of ctx.store) {
    assert.doesNotMatch(text, /PROJECT_ID|PROJECT_REF|ACCESS_TOKEN|sbp_|zzprojectzz/, path)
  }
})

test('a second run changes nothing', async () => {
  const ctx = setup()
  await ctx.run()
  const before = new Map(ctx.store)
  ctx.events.length = 0
  await ctx.run()
  assert.deepEqual(ctx.store, before)
  assert.deepEqual(
    ctx.events.filter((event) => event.startsWith('write ')),
    [],
  )
})

test('nodeFs reads, writes and checks files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stack-init-'))
  try {
    const file = join(dir, 'a.env')
    assert.equal(nodeFs.exists(file), false)
    nodeFs.write(file, 'A=1\n')
    assert.equal(nodeFs.exists(file), true)
    assert.equal(nodeFs.read(file), 'A=1\n')
    assert.equal(readFileSync(file, 'utf8'), 'A=1\n')
    writeFileSync(file, 'B=2\n')
    assert.equal(nodeFs.read(file), 'B=2\n')
    assert.ok(existsSync(file))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('nodeExec returns what the command printed, in the given directory and environment', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stack-init-'))
  try {
    const out = await nodeExec(
      process.execPath,
      ['-e', 'console.log(process.cwd() + "|" + process.env.INFRA_INIT_PROBE)'],
      { cwd: dir, env: { ...process.env, INFRA_INIT_PROBE: 'yes' } },
    )
    assert.match(out, /stack-init-.*\|yes\n$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('nodeExec rejects when the command fails or does not exist', async () => {
  const options = { cwd: tmpdir(), env: process.env }
  await assert.rejects(
    nodeExec(process.execPath, ['-e', 'process.exit(3)'], options),
    /exited with 3/,
  )
  await assert.rejects(nodeExec('opos-no-such-command-xyz', [], options), /ENOENT/)
})

test('initStack leaves the comments, export lines and unknown keys of an existing .env', async () => {
  const mine = '# LEGACY=abc\nexport MINE=2\n  INDENTED=3\nINVITE_SECRET=mine\n'
  const ctx = setup({ files: { 'apps/api/.env': mine } })
  await ctx.run()
  assert.ok(ctx.text('apps/api/.env').startsWith(mine))
  assert.equal(ctx.value('apps/api/.env', 'INVITE_SECRET'), 'mine')
})

test('initStack does not rewrite an .env that has nothing to fill', async () => {
  const ctx = setup()
  await ctx.run()
  ctx.events.length = 0
  await ctx.run()
  assert.deepEqual(ctx.events, [
    'exec supabase start',
    'exec supabase status -o env',
    `exec ${STORAGE_UP}`,
    'exec pnpm db:roles',
  ])
})

test('initStack warns about an address that differs from the template, naming no value', async () => {
  const ctx = setup({
    files: {
      'apps/api/.env': 'PANEL_URL=http://panel.old.example:1\n',
      'apps/panel/.env': 'VITE_API_URL=http://api.opos.localhost:3001\n',
    },
  })
  await ctx.run()
  assert.deepEqual(ctx.warnings, [
    'apps/api/.env: PANEL_URL differs from apps/api/.env.example; change it by hand if the address is not meant to differ',
  ])
})

// The panel links the portal it was built with: a local portal on another port is set by hand.
test("initStack warns about a panel's portal URL that differs from the template", async () => {
  const ctx = setup({ files: { 'apps/panel/.env': 'VITE_PORTAL_URL=http://opos.localhost:1\n' } })
  await ctx.run()
  assert.deepEqual(ctx.warnings, [
    'apps/panel/.env: VITE_PORTAL_URL differs from apps/panel/.env.example; change it by hand if the address is not meant to differ',
  ])
})

// The portal leads an org to the panel it was built with: a local panel on another port is set
// by hand.
test("initStack warns about a portal's panel URL that differs from the template", async () => {
  const ctx = setup({
    files: { 'apps/portal/.env': 'VITE_PANEL_URL=http://panel.opos.localhost:1\n' },
  })
  await ctx.run()
  assert.deepEqual(ctx.warnings, [
    'apps/portal/.env: VITE_PANEL_URL differs from apps/portal/.env.example; change it by hand if the address is not meant to differ',
  ])
})

test('initStack does not warn about an address that is empty or equal to the template', async () => {
  const ctx = setup({ files: { 'apps/api/.env': 'PANEL_URL=\nAPI_URL=\n' } })
  await ctx.run()
  assert.deepEqual(ctx.warnings, [])
})

test('initStack warns about a database URL on another port than the stack reports, naming no value', async () => {
  const ctx = setup({
    files: {
      'apps/api/.env': [
        'DATABASE_URL=postgres://old_role:hunter2@127.0.0.1:5432/opos',
        'DATABASE_GLOBAL_URL=postgres://old_global:hunter2@127.0.0.1:54322/postgres',
        'DATABASE_MIGRATION_URL=postgres://old_migrator:hunter2@db.example/opos',
        '',
      ].join('\n'),
      'packages/db/.env': 'DATABASE_MIGRATION_URL=not a url hunter2\n',
    },
  })
  await ctx.run()
  const advice =
    'on another port than the local stack reports; a checkout from before this stack removes its .env files and runs pnpm stack:init'
  assert.deepEqual(ctx.warnings, [
    `apps/api/.env: DATABASE_URL is ${advice}`,
    `apps/api/.env: DATABASE_MIGRATION_URL is ${advice}`,
    `packages/db/.env: DATABASE_MIGRATION_URL is ${advice}`,
  ])
  for (const warning of ctx.warnings) {
    assert.doesNotMatch(warning, /hunter2|old_|5432|db\.example|postgres:/)
  }
})

test('initStack warns before it runs db:roles, which a stale URL makes fail', async () => {
  const ctx = setup({
    files: { 'packages/db/.env': 'DATABASE_MIGRATION_URL=postgres://x:y@127.0.0.1:5432/opos\n' },
  })
  await ctx.run()
  const warned = ctx.events.findIndex((event) => event.startsWith('warn packages/db/.env:'))
  assert.notEqual(warned, -1)
  assert.ok(warned < ctx.events.indexOf('exec pnpm db:roles'))
})

test('initStack does not warn about a database URL the file does not hold', async () => {
  const ctx = setup({
    templates: {
      ...TEMPLATES,
      'apps/api/.env.example': TEMPLATES['apps/api/.env.example'].replace(
        'DATABASE_MIGRATION_URL=\n',
        '',
      ),
    },
  })
  await ctx.run()
  assert.deepEqual(ctx.warnings, [])
})

test('initStack does not warn about the database URLs it wrote, or a moved port the stack reports', async () => {
  const fresh = setup()
  await fresh.run()
  await fresh.run()
  assert.deepEqual(fresh.warnings, [])

  const moved = setup({
    status: STATUS.replace('54322', '25432'),
    files: { 'packages/db/.env': 'DATABASE_MIGRATION_URL=postgres://x:y@127.0.0.1:25432/opos\n' },
  })
  await moved.run()
  assert.deepEqual(
    moved.warnings.filter((line) => line.startsWith('packages/db')),
    [],
  )
})

test('initStack refuses two different hook secrets, naming the key and no value', async () => {
  const ctx = setup({
    files: {
      'supabase/.env': 'SEND_EMAIL_HOOK_SECRET=v1,whsec_AAAA\n',
      'apps/api/.env': 'SEND_EMAIL_HOOK_SECRET=v1,whsec_BBBB\n',
    },
  })
  await assert.rejects(ctx.run(), (error) => {
    assert.match(error.message, /SEND_EMAIL_HOOK_SECRET/)
    assert.doesNotMatch(error.message, /AAAA|BBBB/)
    return true
  })
  assert.deepEqual(ctx.events, [])
})

test('initStack accepts the same hook secret in both files', async () => {
  const same = `v1,whsec_${Buffer.alloc(32, 5).toString('base64')}`
  const ctx = setup({
    files: {
      'supabase/.env': `SEND_EMAIL_HOOK_SECRET=${same}\n`,
      'apps/api/.env': `SEND_EMAIL_HOOK_SECRET=${same}\n`,
    },
  })
  await ctx.run()
})

test('nodeExec names the signal that killed a command, and points SIGKILL at mise', async () => {
  const options = { cwd: tmpdir(), env: process.env }
  const kill = (signal) => ['-e', `process.kill(process.pid, '${signal}')`]
  await assert.rejects(
    nodeExec(process.execPath, kill('SIGTERM'), options),
    (error) =>
      /killed by SIGTERM/.test(error.message) && !/run it through mise/.test(error.message),
  )
  await assert.rejects(
    nodeExec(process.execPath, kill('SIGKILL'), options),
    (error) => /killed by SIGKILL/.test(error.message) && /run it through mise/.test(error.message),
  )
})

test('nodeExec prints what a failed command wrote to stdout only when asked to', async () => {
  const options = { cwd: tmpdir(), env: process.env }
  const fail = ['-e', 'console.log("cause: roles refused"); process.exit(1)']
  const written = []
  const write = process.stderr.write
  process.stderr.write = (chunk) => (written.push(String(chunk)), true)
  try {
    await assert.rejects(nodeExec(process.execPath, fail, options), /exited with 1/)
    assert.deepEqual(written, [])
    await assert.rejects(
      nodeExec(process.execPath, fail, { ...options, showOutputOnFailure: true }),
      /exited with 1/,
    )
    assert.match(written.join(''), /cause: roles refused/)
    written.length = 0
    await nodeExec(process.execPath, ['-e', 'console.log("fine")'], {
      ...options,
      showOutputOnFailure: true,
    })
    assert.deepEqual(written, [])
  } finally {
    process.stderr.write = write
  }
})

test('initStack asks for the output of db:roles on failure and of no other command', async () => {
  const ctx = setup()
  await ctx.run()
  assert.equal(ctx.snapshots['pnpm db:roles'].options.showOutputOnFailure, true)
  for (const [line, { options }] of Object.entries(ctx.snapshots)) {
    if (line !== 'pnpm db:roles') assert.notEqual(options.showOutputOnFailure, true, line)
  }
})

test('a rerun after removing packages/db/.env gives the roles the passwords apps/api/.env holds', async () => {
  const first = setup()
  await first.run()
  const api = first.text('apps/api/.env')
  const appPassword = first.value('packages/db/.env', 'OPOS_APP_PASSWORD')
  const globalPassword = first.value('packages/db/.env', 'OPOS_APP_GLOBAL_PASSWORD')

  const second = setup({ files: { 'apps/api/.env': api } })
  await second.run()

  assert.equal(second.value('packages/db/.env', 'OPOS_APP_PASSWORD'), appPassword)
  assert.equal(second.value('packages/db/.env', 'OPOS_APP_GLOBAL_PASSWORD'), globalPassword)
  assert.equal(
    second.value('apps/api/.env', 'DATABASE_URL'),
    first.value('apps/api/.env', 'DATABASE_URL'),
  )
})

test('a rerun keeps the password of opos_admin that packages/db/.env holds', async () => {
  const run = setup({ files: { 'packages/db/.env': 'OPOS_ADMIN_PASSWORD=kept\n' } })
  await run.run()

  assert.equal(run.value('packages/db/.env', 'OPOS_ADMIN_PASSWORD'), 'kept')
  assert.equal(
    run.value('apps/api/.env', 'DATABASE_ADMIN_URL'),
    'postgres://opos_admin:kept@127.0.0.1:54322/postgres',
  )
})

test('a rerun after removing packages/db/.env gives opos_admin the password apps/api/.env holds', async () => {
  const first = setup()
  await first.run()
  const adminPassword = first.value('packages/db/.env', 'OPOS_ADMIN_PASSWORD')

  const second = setup({ files: { 'apps/api/.env': first.text('apps/api/.env') } })
  await second.run()

  assert.equal(second.value('packages/db/.env', 'OPOS_ADMIN_PASSWORD'), adminPassword)
})

test('the password of packages/db/.env wins over the one in the URLs of apps/api/.env', async () => {
  const run = setup({
    files: {
      'packages/db/.env': 'OPOS_APP_PASSWORD=kept\n',
      'apps/api/.env': 'DATABASE_URL=postgres://opos_app:other@127.0.0.1:54322/postgres\n',
    },
  })
  await run.run()

  assert.equal(run.value('packages/db/.env', 'OPOS_APP_PASSWORD'), 'kept')
})

for (const [name, url] of [
  ['a URL with no password', 'postgres://opos_app@127.0.0.1:54322/postgres'],
  ['text that is no URL', 'not a url'],
]) {
  test(`${name} in apps/api/.env gives the roles a new password`, async () => {
    const run = setup({ files: { 'apps/api/.env': `DATABASE_URL=${url}\n` } })
    await run.run()

    assert.match(run.value('packages/db/.env', 'OPOS_APP_PASSWORD'), /^[0-9a-f]{64}$/)
  })
}
