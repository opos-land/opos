import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'

const cockpit = fileURLToPath(new URL('../infra/modules/cockpit/', import.meta.url))

it('provides the operator key on standard input for every Cockpit request', (t) => {
  const key = 'fixture-key'
  const bin = mkdtempSync(join(tmpdir(), 'cockpit-rules-'))
  t.after(() => rmSync(bin, { recursive: true, force: true }))
  writeFileSync(
    join(bin, 'curl'),
    `#!/bin/sh
set -eu
case "$*" in
  *'${key}'*) echo 'key passed in curl arguments' >&2; exit 1 ;;
esac
IFS= read -r header
[ "$header" = 'X-Auth-Token: ${key}' ]
case " $* " in
  *' -X DELETE '*) printf '404' ;;
  *' -X POST '*) echo 'received POST header' ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o700 },
  )
  const result = spawnSync(
    'sh',
    [
      join(cockpit, 'rules.sh'),
      'https://cockpit.example',
      '/rules',
      join(cockpit, 'rules/metrics'),
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SCW_SECRET_KEY: key },
      timeout: 5000,
    },
  )
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^received POST header$/m)
})
