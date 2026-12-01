// The backup of production (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
// docs/specs/0020-production-deployment.md, B1 and X4): an encrypted dump of public, auth and
// drizzle into the backups bucket, run every six hours and before every release. The script runs
// with pg_dump, age, curl and date replaced by fakes that log their call.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const BACKUP = fileURLToPath(new URL('../infra/docker/backup.sh', import.meta.url))

const PASSWORD = 'db-password-never-an-argument'
const SECRET = 's3-secret-never-an-argument'
const RECIPIENT = 'age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p'

const ENV = {
  PGHOST: 'aws-0-eu-central-1.pooler.supabase.com',
  PGPORT: '5432',
  PGUSER: 'postgres.abcdefghijklmnopqrst',
  PGPASSWORD: PASSWORD,
  PGDATABASE: 'postgres',
  PGSSLMODE: 'verify-full',
  PGSSLROOTCERT: '/etc/ssl/supabase/ca.crt',
  BACKUP_RECIPIENT: RECIPIENT,
  BACKUP_ENDPOINT: 'https://s3.fr-par.scw.cloud',
  BACKUP_REGION: 'fr-par',
  BACKUP_BUCKET: 'production-opos-land-backups',
  BACKUP_ACCESS_KEY_ID: 'SCWBACKUPKEY',
  BACKUP_SECRET_ACCESS_KEY: SECRET,
}

/**
 * Runs the backup with fakes on the path: pg_dump prints a dump, age copies its input to its
 * output with a mark, curl keeps the file it uploads and the configuration it reads from stdin.
 * The command named `fail` fails. Returns the exit status, the calls in order, what curl read and
 * what it uploaded.
 */
function runBackup({ env = ENV, args = [], fail = '' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'backup-'))
  const log = join(dir, 'log')
  const fakes = {
    pg_dump: 'printf "DUMP"',
    age: 'out=""; while [ $# -gt 0 ]; do [ "$1" = --output ] && out=$2; shift; done; { printf "AGE:"; cat; } > "$out"',
    curl: 'cat > "$DIR/config"; file=""; while [ $# -gt 0 ]; do [ "$1" = --upload-file ] && file=$2; shift; done; cp "$file" "$DIR/uploaded"',
    date: 'echo 2026-11-30T061500Z',
  }
  for (const [name, body] of Object.entries(fakes)) {
    const fake = join(dir, name)
    writeFileSync(
      fake,
      `#!/bin/sh\necho "${name} $*" >> "$LOG"\n[ "${name}" = "$FAIL" ] && exit 3\n${body}\n`,
    )
    chmodSync(fake, 0o755)
  }
  const { status, stderr } = spawnSync('sh', [BACKUP, ...args], {
    env: { PATH: `${dir}:/usr/bin:/bin`, LOG: log, DIR: dir, FAIL: fail, ...env },
    encoding: 'utf8',
  })
  const read = (name) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : '')
  const calls = read('log').trim().split('\n').filter(Boolean)
  const result = { status, stderr, calls, config: read('config'), uploaded: read('uploaded') }
  rmSync(dir, { recursive: true })
  return result
}

const OBJECT = 'https://s3.fr-par.scw.cloud/production-opos-land-backups'

describe('the backup of production', () => {
  it('dumps public, auth and drizzle, encrypts the dump to the recipient and uploads it', () => {
    const { status, calls, uploaded } = runBackup()

    assert.equal(status, 0)
    // pg_dump and age run side by side in a pipe, so either may log first.
    assert.deepEqual(calls.map((call) => call.split(' ')[0]).sort(), [
      'age',
      'curl',
      'date',
      'pg_dump',
    ])
    assert.ok(calls.at(-1).startsWith('curl '))
    const call = (name) => calls.find((line) => line.startsWith(`${name} `))
    assert.equal(
      call('pg_dump'),
      'pg_dump --format=custom --no-owner --schema=public --schema=auth --schema=drizzle',
    )
    assert.match(call('age'), new RegExp(`^age --encrypt --recipient ${RECIPIENT} --output \\S+$`))
    assert.match(calls.at(-1), new RegExp(`${OBJECT}/2026-11-30T061500Z-scheduled\\.dump\\.age$`))
    assert.equal(uploaded, 'AGE:DUMP')
  })

  it('names the dump a release makes apart from the scheduled ones', () => {
    const { status, calls } = runBackup({ args: ['release'] })

    assert.equal(status, 0)
    assert.match(calls.at(-1), new RegExp(`${OBJECT}/2026-11-30T061500Z-release\\.dump\\.age$`))
  })

  it('refuses an argument other than scheduled or release', () => {
    const { status, calls } = runBackup({ args: ['nightly'] })

    assert.notEqual(status, 0)
    assert.deepEqual(calls, [])
  })

  it('signs the upload for the bucket, with the key read from stdin', () => {
    const { calls, config } = runBackup()

    assert.match(calls.at(-1), /--aws-sigv4 aws:amz:fr-par:s3 /)
    assert.match(calls.at(-1), / -K - /)
    assert.match(calls.at(-1), / --fail /)
    assert.equal(config, `user = "SCWBACKUPKEY:${SECRET}"\n`)
  })

  // docs/specs/0015-deployment.md, S4: no secret is ever an argument of a command.
  it('never passes the database password or the bucket key as an argument', () => {
    for (const call of runBackup().calls) {
      assert.ok(!call.includes(PASSWORD), call)
      assert.ok(!call.includes(SECRET), call)
    }
  })

  it('refuses to start without each of its settings', () => {
    for (const name of Object.keys(ENV)) {
      const env = { ...ENV }
      delete env[name]
      const { status, calls } = runBackup({ env })
      assert.notEqual(status, 0, name)
      assert.deepEqual(calls, [], name)
    }
  })

  it('refuses a connection that does not verify the server', () => {
    const { status, calls } = runBackup({ env: { ...ENV, PGSSLMODE: 'require' } })

    assert.notEqual(status, 0)
    assert.deepEqual(calls, [])
  })

  it('refuses a recipient that is not an age public key', () => {
    const { status, calls } = runBackup({ env: { ...ENV, BACKUP_RECIPIENT: 'AGE-SECRET-KEY-1X' } })

    assert.notEqual(status, 0)
    assert.deepEqual(calls, [])
  })

  it('uploads nothing when the dump or its encryption fails', () => {
    for (const fail of ['pg_dump', 'age']) {
      const { status, calls } = runBackup({ fail })
      assert.notEqual(status, 0, fail)
      assert.ok(!calls.some((call) => call.startsWith('curl')), fail)
    }
  })

  it('fails when the upload fails', () => {
    assert.notEqual(runBackup({ fail: 'curl' }).status, 0)
  })
})

// docs/adr/0114: Dev's server pulls each new dump with a key that only reads, keeps its copies three
// months, and deletes none because the bucket did
describe("Dev's copy of the backups", () => {
  const compose = readFileSync(
    fileURLToPath(new URL('../infra/modules/backups-pull/compose.yaml.tftpl', import.meta.url)),
    'utf8',
  )

  it('copies new dumps and never removes or changes one it holds', () => {
    assert.match(compose, /rclone copy /)
    assert.doesNotMatch(compose, /rclone (sync|move|delete|purge|bisync)/)
    assert.match(compose, /--immutable/)
  })

  it('removes a copy only once it is older than the retention', () => {
    assert.match(
      compose,
      /find \/backups -name '\*\.dump\.age' -mtime \+\$\{retention_days\} -delete/,
    )
  })

  it('reads the bucket with the read key, which the compose file never holds', () => {
    assert.match(
      compose,
      /RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY: \$\$\{BACKUPS_SECRET_ACCESS_KEY\}/,
    )
    const dev = readFileSync(
      fileURLToPath(new URL('../infra/live/dev/env.yaml', import.meta.url)),
      'utf8',
    )
    assert.match(dev, /^ {2}image: rclone\/rclone:[\d.]+@sha256:[0-9a-f]{64}$/m)
    assert.match(dev, /^ {4}- backups-read-key$/m)
  })
})
