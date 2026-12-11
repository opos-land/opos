import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { badge, color, main } from './badges.mjs'

const COMMIT = '087839a6e1f0c4b2d3a5e6f7a8b9c0d1e2f3a4b5'

describe('color', () => {
  // docs/adr/0163-publish-the-readmes-badges-from-a-workflow-that-writes-the-badges-branch.md
  it('colours a deployment that succeeded green and one that failed red', () => {
    assert.equal(color('success'), 'success')
    assert.equal(color('failure'), 'critical')
    assert.equal(color('error'), 'critical')
  })

  it('colours a deployment still on its way yellow', () => {
    for (const state of ['queued', 'pending', 'in_progress', 'waiting']) {
      assert.equal(color(state), 'yellow', state)
    }
  })

  it('colours anything else grey', () => {
    assert.equal(color('inactive'), 'inactive')
    assert.equal(color(''), 'inactive')
    assert.equal(color('unheard-of'), 'inactive')
  })
})

describe('badge', () => {
  it("names production's release by its tag", () => {
    assert.deepEqual(badge(['production', 'success', '2026.12.10']), {
      schemaVersion: 1,
      label: 'production',
      message: '2026.12.10',
      color: 'success',
    })
  })

  it("names Dev's release by the pull request that made its commit", () => {
    assert.deepEqual(badge(['dev', 'failure', COMMIT, '293']), {
      schemaVersion: 1,
      label: 'dev',
      message: '#293',
      color: 'critical',
    })
  })

  it("names Dev's release by its short commit when no pull request made it", () => {
    assert.equal(badge(['dev', 'success', COMMIT, '']).message, '087839a')
    assert.equal(badge(['dev', 'success', COMMIT]).message, '087839a')
  })

  it('says none for an environment never released', () => {
    assert.deepEqual(badge(['production', '', '']), {
      schemaVersion: 1,
      label: 'production',
      message: 'none',
      color: 'inactive',
    })
    assert.equal(badge(['dev', '', '', '']).message, 'none')
  })

  it('refuses a pull request that is not a number', () => {
    assert.throws(() => badge(['dev', 'success', COMMIT, '29x']), /pull request/)
  })

  it('refuses an environment it does not know', () => {
    assert.throws(() => badge(['stage', 'success', 'x']), /environment/)
  })
})

describe('main', () => {
  it("prints the badge's JSON", () => {
    const out = []
    assert.equal(
      main(['dev', 'in_progress', COMMIT, '7'], (line) => out.push(line)),
      0,
    )
    assert.deepEqual(JSON.parse(out.join('\n')), {
      schemaVersion: 1,
      label: 'dev',
      message: '#7',
      color: 'yellow',
    })
  })

  it('returns 1 with the reason for arguments it cannot read', () => {
    const errors = []
    assert.equal(
      main(
        ['stage'],
        () => {},
        (line) => errors.push(line),
      ),
      1,
    )
    assert.match(errors.join('\n'), /environment/)
    assert.match(errors.join('\n'), /Usage/)
  })
})
