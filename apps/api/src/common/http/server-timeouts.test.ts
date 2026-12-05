import { createServer } from 'node:http'
import { describe, expect, it } from 'vitest'
import { applyServerTimeouts } from './server-timeouts'

describe('applyServerTimeouts', () => {
  it('ends a request whose headers or body take too long, and a connection that stalls', () => {
    const server = createServer()
    applyServerTimeouts(server)

    expect(server.headersTimeout).toBe(20_000)
    expect(server.requestTimeout).toBe(120_000)
    // Node keeps a connection with no activity for ever by default: a client that stops reading
    // an answer would hold it, and the answer, until it goes.
    expect(server.timeout).toBe(120_000)
  })
})
