// The backup of production (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
// docs/adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md,
// docs/specs/0020-production-deployment.md, B1, B5 and X4): an encrypted dump of public, auth and
// drizzle into the backups bucket, run every six hours and before every release, and once a day an
// encrypted archive of the bucket of uploaded files. The script runs with pg_dump, rclone, tar, age,
// curl and date replaced by fakes that log their call.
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
const FILES_SECRET = 'files-secret-never-an-argument'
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

const BACKUP_ENV = Object.fromEntries(
  Object.entries(ENV).filter(([name]) => name.startsWith('BACKUP_')),
)

/** The archive of the files needs the bucket of uploaded files and the backups bucket, no database. */
const FILES_ENV = {
  FILES_ENDPOINT: 'https://s3.fr-par.scw.cloud',
  FILES_REGION: 'fr-par',
  FILES_BUCKET: 'production-opos-land-files',
  FILES_ACCESS_KEY_ID: 'SCWFILESKEY',
  FILES_SECRET_ACCESS_KEY: FILES_SECRET,
  ...BACKUP_ENV,
}

/**
 * Runs the backup with fakes on the path: pg_dump prints a dump, rclone copies one file into the
 * directory it is given and keeps the settings it read from its environment, tar prints an
 * archive, age copies its input to its output with a mark, curl keeps the file it uploads and the
 * configuration it reads from stdin, rclone rcat keeps what it read once its input ended.
 * `fakes` adds or replaces fakes. The command named `fail` fails, and `rcat` fails rclone's upload
 * alone. Returns the exit status, the calls in order, what curl read, what was uploaded and what
 * rclone read from its environment.
 */
function runBackup({ env = ENV, args = [], fail = '', fakes: extra = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'backup-'))
  const log = join(dir, 'log')
  const fakes = {
    pg_dump: 'printf "DUMP"',
    rclone: [
      'if [ "$1" = rcat ]; then',
      '  env | grep "^RCLONE_CONFIG_BACKUPS_" | sort > "$DIR/rcat-env"',
      '  [ "$FAIL" = rcat ] && exit 4',
      '  cat > "$DIR/part" && mv "$DIR/part" "$DIR/uploaded"',
      'else',
      '  env | grep "^RCLONE_CONFIG_FILES_" | sort > "$DIR/rclone-env"; for last; do :; done; mkdir -p "$last" && printf PICTURE > "$last/picture.jpg"',
      'fi',
    ].join('\n'),
    tar: 'printf "TAR"',
    age: 'out=""; while [ $# -gt 0 ]; do [ "$1" = --output ] && out=$2; shift; done; if [ -n "$out" ]; then { printf "AGE:"; cat; } > "$out"; else printf "AGE:"; cat; fi',
    curl: 'cat > "$DIR/config"; file=""; while [ $# -gt 0 ]; do [ "$1" = --upload-file ] && file=$2; shift; done; cp "$file" "$DIR/uploaded"',
    date: 'echo 2026-11-30T061500Z',
    ...extra,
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
  const result = {
    status,
    stderr,
    calls,
    config: read('config'),
    uploaded: read('uploaded'),
    rcloneEnv: read('rclone-env'),
    rcatEnv: read('rcat-env'),
  }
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

  it('refuses an argument other than scheduled, release or files', () => {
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

describe('the archive of the uploaded files', () => {
  const runFiles = (options = {}) => runBackup({ env: FILES_ENV, args: ['files'], ...options })

  it('copies the bucket of uploaded files, archives it, encrypts it to the recipient and uploads it', () => {
    const { status, calls, uploaded } = runFiles()

    assert.equal(status, 0)
    const names = calls.map((call) => call.split(' ')[0])
    assert.ok(names.indexOf('rclone') < names.indexOf('tar'))
    assert.deepEqual([...names].sort(), ['age', 'date', 'rclone', 'rclone', 'tar'])
    const call = (start) => calls.find((line) => line.startsWith(start))
    assert.match(
      call('rclone copy'),
      /^rclone copy --exclude \/\*\/\*\/\*\/upload files:production-opos-land-files \S+$/,
    )
    assert.match(call('tar'), /^tar -C \S+ -cf - \.$/)
    assert.equal(call('age'), `age --encrypt --recipient ${RECIPIENT}`)
    assert.equal(
      call('rclone rcat'),
      'rclone rcat backups:production-opos-land-backups/2026-11-30T061500Z-files.tar.age',
    )
    assert.ok(!names.includes('curl'))
    assert.equal(uploaded, 'AGE:TAR')
  })

  // The archive streams into a multipart upload: neither Scaleway's 5 GB for one upload nor
  // scratch space for a second copy bounds it.
  it('streams the archive into its upload, holding no copy of it and no size limit', () => {
    const { status, calls } = runFiles({ fakes: { wc: 'echo 5000000001' } })

    assert.equal(status, 0)
    assert.ok(!calls.some((call) => call.startsWith('wc')))
    assert.ok(!calls.some((call) => / --output /.test(call)))
  })

  it('reads the bucket of uploaded files with its own key, through the environment', () => {
    const { rcloneEnv } = runFiles()

    assert.equal(
      rcloneEnv,
      [
        'RCLONE_CONFIG_FILES_ACCESS_KEY_ID=SCWFILESKEY',
        'RCLONE_CONFIG_FILES_ENDPOINT=https://s3.fr-par.scw.cloud',
        'RCLONE_CONFIG_FILES_PROVIDER=Scaleway',
        'RCLONE_CONFIG_FILES_REGION=fr-par',
        `RCLONE_CONFIG_FILES_SECRET_ACCESS_KEY=${FILES_SECRET}`,
        'RCLONE_CONFIG_FILES_TYPE=s3',
        '',
      ].join('\n'),
    )
  })

  // rclone reads an upload of unknown size back to learn what it stored, whatever no_head says
  // (docs/adr/0162-let-the-backups-key-read-back-what-it-uploads.md)
  it('uploads with the key of the backups bucket, through the environment, and reads the archive back', () => {
    const { rcatEnv } = runFiles()

    assert.equal(
      rcatEnv,
      [
        'RCLONE_CONFIG_BACKUPS_ACCESS_KEY_ID=SCWBACKUPKEY',
        'RCLONE_CONFIG_BACKUPS_CHUNK_SIZE=64M',
        'RCLONE_CONFIG_BACKUPS_ENDPOINT=https://s3.fr-par.scw.cloud',
        'RCLONE_CONFIG_BACKUPS_NO_CHECK_BUCKET=true',
        'RCLONE_CONFIG_BACKUPS_PROVIDER=Scaleway',
        'RCLONE_CONFIG_BACKUPS_REGION=fr-par',
        `RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY=${SECRET}`,
        'RCLONE_CONFIG_BACKUPS_TYPE=s3',
        'RCLONE_CONFIG_BACKUPS_UPLOAD_CONCURRENCY=2',
        '',
      ].join('\n'),
    )
  })

  it('never passes a key as an argument', () => {
    for (const call of runFiles().calls) {
      assert.ok(!call.includes(SECRET), call)
      assert.ok(!call.includes(FILES_SECRET), call)
    }
  })

  it('needs no database, and refuses to start without each of its settings', () => {
    assert.equal(runFiles().status, 0)
    for (const name of Object.keys(FILES_ENV)) {
      const env = { ...FILES_ENV }
      delete env[name]
      const { status, calls } = runFiles({ env })
      assert.notEqual(status, 0, name)
      assert.deepEqual(calls, [], name)
    }
  })

  // The upload ends only once the archive is whole: a failure stops it before its last part, so no
  // part of an archive is ever an object.
  it('uploads nothing when the copy, the archive or its encryption fails', () => {
    for (const fail of ['rclone', 'tar', 'age']) {
      const { status, stderr, uploaded } = runFiles({ fail })
      assert.notEqual(status, 0, fail)
      assert.match(stderr, /nothing uploaded/, fail)
      assert.equal(uploaded, '', fail)
    }
  })

  it('fails when the upload fails', () => {
    const { status, stderr } = runFiles({ fail: 'rcat' })

    assert.notEqual(status, 0)
    assert.match(stderr, /upload/)
  })
})

// docs/adr/0162-let-the-backups-key-read-back-what-it-uploads.md: the backup's key writes the
// backups bucket and reads back what it wrote, which the job can open no more than anyone without
// the identity; it deletes nothing and lists no bucket
describe("the backup's key", () => {
  const stack = readFileSync(
    fileURLToPath(new URL('../infra/live/production/terragrunt.stack.hcl', import.meta.url)),
    'utf8',
  )
  const permissions = (key) =>
    JSON.parse(
      new RegExp(`"${key}" = \\{[\\s\\S]*?\\n\\s+permission_sets += (\\[[^\\]]*\\])`).exec(
        stack,
      )?.[1] ?? 'null',
    )

  it('writes objects into the backups bucket and reads them back, and nothing more', () => {
    assert.deepEqual(permissions('backups-write'), [
      'ObjectStorageObjectsWrite',
      'ObjectStorageObjectsRead',
    ])
  })
})

// docs/adr/0114: Dev's server pulls each new dump with a key that only reads, keeps its copies three
// months, and deletes none because the bucket did
describe("Dev's copy of the backups", () => {
  const main = readFileSync(
    fileURLToPath(new URL('../infra/modules/backups-pull/main.tf', import.meta.url)),
    'utf8',
  )
  // The loop of the pull container
  const loop = /args = \[<<-EOT\n([\s\S]*?)\n\s*EOT/.exec(main)?.[1] ?? ''

  it('copies new dumps and never removes or changes one it holds', () => {
    assert.match(loop, /rclone copy /)
    assert.doesNotMatch(loop, /rclone (sync|move|delete|purge|bisync)/)
    assert.match(loop, /--immutable/)
  })

  it('removes a copy, a dump or an archive of the files, only once it is older than the retention', () => {
    assert.match(loop, /find \/backups -name '\*\.age' -mtime \+\$\{var\.retention_days\} -delete/)
  })

  it('reads the bucket with the read key, from a Secret of the cluster alone', () => {
    assert.match(
      main,
      /RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY = base64decode\(data\.scaleway_secret_version\.read_key\[0\]\.data\)/,
    )
    assert.doesNotMatch(loop, /SECRET_ACCESS_KEY|ACCESS_KEY_ID/)
    const dev = readFileSync(
      fileURLToPath(new URL('../infra/live/dev/env.yaml', import.meta.url)),
      'utf8',
    )
    assert.match(dev, /^ {2}image: rclone\/rclone:[\d.]+@sha256:[0-9a-f]{64}$/m)
    assert.match(dev, /^ {4}- backups-read-key$/m)
  })

  // The public repository holds no access key: both halves of the read key are Dev's secrets
  it("reads both halves of the read key from Dev's secrets, never from the repository", () => {
    const dev = readFileSync(
      fileURLToPath(new URL('../infra/live/dev/env.yaml', import.meta.url)),
      'utf8',
    )
    assert.match(dev, /^ {4}- backups-read-access-key$/m)
    assert.doesNotMatch(dev, /SCW[A-Z0-9]{17}/)
    assert.match(
      main,
      /BACKUPS_ACCESS_KEY_ID += base64decode\(data\.scaleway_secret_version\.read_access_key\[0\]\.data\)/,
    )
  })
})
