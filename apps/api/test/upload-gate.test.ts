import { type AddressInfo, connect } from 'node:net'
import { type NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ROUTE_RATE_LIMITS, RouteRateLimiter } from '../src/common/rate-limit/route-rate-limit'
import { createApp } from './app'
import { createAccount, deleteCreatedAccounts, originOf, sessionHeaders, signIn } from './auth'
import { closeTenantDb } from './tenants'

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedAccounts()
  await app.close()
  await closeTenantDb()
})

/**
 * Sends the head of an upload of 20 MB and the first bytes of its body, never the rest: the
 * status line the API answers with, or `null` when it waits for the body instead.
 */
async function answerBeforeTheBody(headers: Record<string, string>) {
  const { port } = app.getHttpServer().address() as AddressInfo
  const socket = connect(port, '127.0.0.1')
  const head = [
    'PUT /me/profile/avatar HTTP/1.1',
    'Host: localhost',
    'Content-Type: application/json',
    `Content-Length: ${20_000_000}`,
    ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
  ]
  socket.write(`${head.join('\r\n')}\r\n\r\n{"file":{"data":"AAAA`)
  let answer = ''
  const answered = new Promise<string>((resolve) => {
    socket.on('data', (chunk) => {
      answer += String(chunk)
      if (answer.includes('\r\n\r\n')) resolve(answer)
    })
  })
  const waited = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000))
  try {
    return await Promise.race([answered, waited])
  } finally {
    socket.destroy()
  }
}

describe('a route that takes a file', () => {
  it('refuses an upload without a session before its body arrives, and closes the connection', async () => {
    const answer = await answerBeforeTheBody({ Origin: originOf('portal') })

    expect(answer).toMatch(/^HTTP\/1\.1 401 /)
    expect(answer).toMatch(/\r\nconnection: close\r\n/i)
  })

  it('refuses an upload with an invalid session before its body arrives', async () => {
    const answer = await answerBeforeTheBody(sessionHeaders('not-a-token'))

    expect(answer).toMatch(/^HTTP\/1\.1 401 /)
  })

  it('refuses an upload of an account out of uploads before its body arrives', async () => {
    const account = await createAccount()
    const token = await signIn(account.email)
    const limiter = app.get(RouteRateLimiter)
    for (let i = 0; i <= ROUTE_RATE_LIMITS.uploads.limit; i++) {
      await limiter.consume('uploads', `account:${account.id}`).catch(() => undefined)
    }

    const answer = await answerBeforeTheBody(sessionHeaders(token))

    expect(answer).toMatch(/^HTTP\/1\.1 429 /)
    expect(answer).toMatch(/\r\nretry-after: \d+\r\n/i)
  })

  // An upload that never sends its body, or one the route refuses after it, holds a slot all the
  // same: it costs one of the account's uploads once admitted.
  it('spends one of the account’s uploads once it admits the body, before reading it', async () => {
    const account = await createAccount()
    const token = await signIn(account.email)
    const consume = vi.spyOn(RouteRateLimiter.prototype, 'consume')
    try {
      expect(await answerBeforeTheBody(sessionHeaders(token))).toBeNull()

      expect(consume).toHaveBeenCalledWith('uploads', `account:${account.id}`)
    } finally {
      consume.mockRestore()
    }
  })

  it('reads the body of a signed-in upload', async () => {
    const account = await createAccount()
    const token = await signIn(account.email)

    const response = await request(app.getHttpServer())
      .put('/me/profile/avatar')
      .set(sessionHeaders(token))
      .send({ file: { name: 'a.gif', type: 'image/gif', data: 'R0lG' } })

    // Past the gate: the storage judges the file.
    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({ code: 'file.type-refused' })
  })
})
