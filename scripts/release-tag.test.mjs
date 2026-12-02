import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { main, nextTag, releasedAs } from './release-tag.mjs'

const DAY = new Date('2026-12-05T10:00:00Z')

describe('nextTag', () => {
  // docs/adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md
  it('names the first release of a day after the day', () => {
    assert.equal(nextTag([], DAY), '2026.12.05')
    assert.equal(nextTag(['2026.12.04', '2026.12.04.2'], DAY), '2026.12.05')
  })

  it('numbers a later release of the same day from two', () => {
    assert.equal(nextTag(['2026.12.05'], DAY), '2026.12.05.2')
    assert.equal(nextTag(['2026.12.05', '2026.12.05.2', '2026.12.05.10'], DAY), '2026.12.05.11')
  })

  it('takes the day in UTC', () => {
    assert.equal(nextTag([], new Date('2026-12-05T23:30:00-02:00')), '2026.12.06')
    assert.equal(nextTag([], new Date('2026-01-01T00:30:00+01:00')), '2025.12.31')
  })

  it('leaves out a tag that names no release', () => {
    assert.equal(
      nextTag(['v1.0.0', '2026.12.05-rc', 'x2026.12.05', '2026.12.05.0x'], DAY),
      '2026.12.05',
    )
  })
})

describe('releasedAs', () => {
  it('names the latest release among the tags of a commit', () => {
    assert.equal(releasedAs(['2026.12.04', '2026.12.05.2', '2026.12.05', 'v1']), '2026.12.05.2')
    assert.equal(releasedAs(['2026.12.05.10', '2026.12.05.9']), '2026.12.05.10')
  })

  it('names nothing for a commit never released', () => {
    assert.equal(releasedAs([]), undefined)
    assert.equal(releasedAs(['v1.0.0']), undefined)
  })
})

describe('main', () => {
  const run = (args, input) => {
    const out = []
    const errors = []
    const code = main(
      args,
      input,
      DAY,
      (line) => out.push(line),
      (line) => errors.push(line),
    )
    return { code, out: out.join('\n'), errors: errors.join('\n') }
  }

  it('prints the next tag for the tags on stdin, one a line', () => {
    assert.deepEqual(run(['next'], '2026.12.05\nv1\n\n'), {
      code: 0,
      out: '2026.12.05.2',
      errors: '',
    })
  })

  it('prints the release of a commit for its tags on stdin, or nothing', () => {
    assert.deepEqual(run(['earlier'], '2026.12.04\n2026.12.05\n'), {
      code: 0,
      out: '2026.12.05',
      errors: '',
    })
    assert.deepEqual(run(['earlier'], ''), { code: 0, out: '', errors: '' })
  })

  it('fails on a command it does not know', () => {
    const { code, errors } = run(['latest'], '')
    assert.equal(code, 1)
    assert.match(errors, /next|earlier/)
  })
})
