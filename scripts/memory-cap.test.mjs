import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { capped, nodeRun } from './memory-cap.mjs'

/** A run of `args` through capped, with systemd's user manager there or not. */
function cap(args, { env = {}, scopes = true, result = { status: 0, signal: null } } = {}) {
  const calls = []
  const out = []
  const status = capped({
    args,
    env: { PATH: '/bin', ...env },
    run: (file, words, options = {}) => {
      calls.push({ file, words, env: options.env, inherit: options.inherit ?? false })
      if (words.at(-1) === 'true') return { status: scopes ? 0 : 1, signal: null }
      return result
    },
    log: (line) => out.push(line),
  })
  return { status, calls, out }
}

const COMMAND = ['turbo', 'run', 'test', '--concurrency=2']

describe('capped', () => {
  it('runs the command in a scope of its own that may not pass 8G, nor swap', () => {
    const { status, calls, out } = cap(COMMAND)
    assert.equal(status, 0)
    assert.deepEqual(calls[0].words, ['--user', '--scope', '--quiet', 'true'])
    assert.deepEqual(calls[1], {
      file: 'systemd-run',
      words: [
        '--user',
        '--scope',
        '--quiet',
        '-p',
        'MemoryMax=8G',
        '-p',
        'MemorySwapMax=0',
        '--',
        ...COMMAND,
      ],
      env: { PATH: '/bin', NODE_OPTIONS: '--max-old-space-size=4096' },
      inherit: true,
    })
    assert.deepEqual(out, [])
  })

  it('takes another size from MEMORY_CAP, and runs uncapped with off', () => {
    assert.ok(cap(COMMAND, { env: { MEMORY_CAP: '12G' } }).calls[1].words.includes('MemoryMax=12G'))
    const { calls, out } = cap(COMMAND, { env: { MEMORY_CAP: 'off' } })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].file, 'turbo')
    assert.deepEqual(out, [])
  })

  it('keeps every heap at 4 GiB, but for a size NODE_OPTIONS already gives', () => {
    const { calls } = cap(COMMAND, { env: { NODE_OPTIONS: '--enable-source-maps' } })
    assert.equal(calls[1].env.NODE_OPTIONS, '--enable-source-maps --max-old-space-size=4096')
    const own = cap(COMMAND, { env: { NODE_OPTIONS: '--max-old-space-size=6144' } })
    assert.equal(own.calls[1].env.NODE_OPTIONS, '--max-old-space-size=6144')
  })

  it("runs uncapped where systemd's user manager does not run, and says so outside CI", () => {
    const { calls, out } = cap(COMMAND, { scopes: false })
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[1].words, COMMAND.slice(1))
    assert.equal(calls[1].file, 'turbo')
    assert.equal(calls[1].env.NODE_OPTIONS, '--max-old-space-size=4096')
    assert.match(out[0], /no memory cap: systemd-run --user cannot make a scope here/)
    assert.deepEqual(cap(COMMAND, { scopes: false, env: { CI: 'true' } }).out, [])
  })

  it('ends with the status of the command, and names the cap when the kernel killed the run', () => {
    assert.equal(cap(COMMAND, { result: { status: 3, signal: null } }).status, 3)
    for (const result of [
      { status: null, signal: 'SIGKILL' },
      { status: 137, signal: null },
    ]) {
      const { status, out } = cap(COMMAND, { result })
      assert.equal(status, 137)
      assert.match(out[0], /went past its memory cap of 8G; MEMORY_CAP=<size> sets another/)
    }
  })

  it('ends with 128 when another signal stopped the command, capped or not', () => {
    const result = { status: null, signal: 'SIGINT' }
    const capped = cap(COMMAND, { result })
    assert.equal(capped.status, 128)
    assert.deepEqual(capped.out, [])
    assert.equal(cap(COMMAND, { result, env: { MEMORY_CAP: 'off' } }).status, 128)
  })

  it('asks for a command', () => {
    const { status, out } = cap([])
    assert.equal(status, 2)
    assert.match(out[0], /^usage: node scripts\/memory-cap\.mjs <command> \[argument\.\.\.\]$/)
  })
})

describe('nodeRun', () => {
  it('returns the status and the signal of the command', () => {
    assert.deepEqual(nodeRun(process.execPath, ['-e', 'process.exit(3)']), {
      status: 3,
      signal: null,
    })
    assert.deepEqual(nodeRun('opos-no-such-tool', []), { status: 127, signal: null })
  })

  it('hands the command the terminal when asked to', () => {
    assert.deepEqual(nodeRun(process.execPath, ['-e', 'process.exit(0)'], { inherit: true }), {
      status: 0,
      signal: null,
    })
  })
})
