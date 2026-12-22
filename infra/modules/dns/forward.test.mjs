import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import worker, { destinations } from './forward.mjs'

/** A message as Email Routing hands it over, whose forward() fails for the addresses in `failing`. */
function message(failing = []) {
  const forwarded = []
  return {
    forwarded,
    async forward(address) {
      forwarded.push(address)
      if (failing.includes(address)) throw new Error(`${address} refused`)
    },
  }
}

describe('destinations', () => {
  it('splits the addresses by commas or lines and drops the blanks and the repeated', () => {
    assert.deepEqual(
      destinations(' a@example.com,b@example.com\n\nc@example.com \na@example.com'),
      ['a@example.com', 'b@example.com', 'c@example.com'],
    )
  })

  it('finds none in an empty or missing value', () => {
    assert.deepEqual(destinations(''), [])
    assert.deepEqual(destinations(undefined), [])
  })
})

describe('email', () => {
  it('forwards the message to every destination', async () => {
    const mail = message()

    await worker.email(mail, { FORWARD_TO: 'a@example.com,b@example.com' })

    assert.deepEqual(mail.forwarded, ['a@example.com', 'b@example.com'])
  })

  it('delivers to the others when one fails, and logs the one it could not reach', async (t) => {
    const logged = t.mock.method(console, 'error', () => {})
    const mail = message(['a@example.com'])

    await worker.email(mail, { FORWARD_TO: 'a@example.com,b@example.com' })

    assert.deepEqual(mail.forwarded, ['a@example.com', 'b@example.com'])
    assert.equal(logged.mock.callCount(), 1)
    assert.match(logged.mock.calls[0].arguments.join(' '), /a@example\.com.*a@example\.com refused/)
  })

  it('fails when it reaches no destination, so that the sender tries again', async (t) => {
    const logged = t.mock.method(console, 'error', () => {})
    const mail = {
      forwarded: [],
      async forward(address) {
        this.forwarded.push(address)
        // The runtime may reject with something other than an Error
        throw 'unavailable'
      },
    }

    await assert.rejects(
      worker.email(mail, { FORWARD_TO: 'a@example.com,b@example.com' }),
      /reached none of 2 destinations/,
    )

    assert.deepEqual(mail.forwarded, ['a@example.com', 'b@example.com'])
    assert.equal(logged.mock.callCount(), 2)
    assert.match(logged.mock.calls[1].arguments.join(' '), /b@example\.com.*unavailable/)
  })

  it('fails without forwarding when no destination is set', async () => {
    const mail = message()

    await assert.rejects(worker.email(mail, { FORWARD_TO: ' \n' }), /names no destination/)

    assert.deepEqual(mail.forwarded, [])
  })
})
