import { Body, Controller, Module, Post, Res } from '@nestjs/common'
import { type NestExpressApplication } from '@nestjs/platform-express'
import * as Sentry from '@sentry/node'
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import { gunzipSync } from 'node:zlib'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startErrorTracking } from '../src/common/errors/error-tracking'
import { ApiError } from '../src/common/errors/api-error'
import { loadEnv } from '../src/config/env'
import { createApp } from './app'

const COMMIT = 'afcc435f75d2b50ee45b1e9cc353302cfead1dbc'
const KEY = 'ab'.repeat(16)
const EMAIL = 'jan.kowalski@example.com'
const JWT = 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVlLWhlcmU'

interface StartedResponse {
  status(code: number): unknown
  write(chunk: string): boolean
}

/** A handler that fails as an unforeseen bug would, with a person's address in its message. */
@Controller('error-tracking-test')
class FailingController {
  @Post('bug')
  bug(@Body() body: { email: string }) {
    throw new Error(`No account for ${body.email}`)
  }

  @Post('expected')
  expected() {
    throw new ApiError(
      503,
      'images.unavailable',
      'The image server is unavailable.',
      undefined,
      undefined,
      { expected: true },
    )
  }

  /** Starts the response, then fails: an error after the response began. */
  @Post('late')
  late(@Res() res: StartedResponse) {
    res.status(200)
    res.write('{"partial":')
    throw new Error('Late failure')
  }

  /** The error Nest's own second reply throws once a response is out already. */
  @Post('headers-sent')
  headersSent(@Res() res: StartedResponse) {
    res.status(200)
    res.write('{"partial":')
    throw Object.assign(new Error('Cannot set headers after they are sent'), {
      code: 'ERR_HTTP_HEADERS_SENT',
    })
  }

  @Post('refused')
  refused() {
    throw new ApiError(400, 'request.invalid', 'Refused.')
  }
}

@Module({ controllers: [FailingController] })
class FailingModule {}

/** The tracker: every envelope it is sent, as text. */
let tracker: Server
let received: { path: string; body: string }[] = []
let app: NestExpressApplication | undefined

/** The events of the envelopes received: each item is a header line, then its payload. */
const events = () =>
  received
    .flatMap(({ body }) => body.split('\n').filter((line) => line.includes('"exception"')))
    .map((line) => JSON.parse(line) as Sentry.Event)

beforeAll(async () => {
  tracker = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      const body = req.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
      received.push({ path: req.url ?? '', body: body.toString('utf8') })
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}')
    })
  })
  tracker.listen(0, '127.0.0.1')
  await once(tracker, 'listening')
  const { port } = tracker.address() as AddressInfo
  const overrides = {
    SOURCE_COMMIT: COMMIT,
    ERRORS_DSN_API: `http://${KEY}@127.0.0.1:${port}/1`,
  }
  startErrorTracking(loadEnv({ ...process.env, ...overrides }))
  app = await createApp(overrides, [FailingModule])
})

beforeEach(() => {
  received = []
})

afterAll(async () => {
  try {
    await app?.close()
  } finally {
    await Sentry.close(2000)
  }
  tracker.close()
})

describe('error tracking of the API', () => {
  it('sends an unexpected error with its stack and release, and nothing personal', async () => {
    const panel = loadEnv().PANEL_URL
    await request(app!.getHttpServer())
      .post('/error-tracking-test/bug?token=secret-in-query')
      .set('Origin', panel)
      .set('Cookie', `opos_access=${JWT}`)
      .set('Authorization', `Bearer ${JWT}`)
      .send({ email: EMAIL, password: 'hunter2' })
      .expect(500)
    await Sentry.flush(2000)

    expect(received.map(({ path }) => path.split('?')[0])).toEqual(['/api/1/envelope/'])
    const [event] = events() as [Sentry.Event]
    expect(event.release).toBe(COMMIT)
    expect(event.tags).toMatchObject({ route: 'POST /error-tracking-test/bug' })
    const [exception] = event.exception?.values ?? []
    expect(exception?.value).toBe('No account for [redacted]')
    const frames = exception?.stacktrace?.frames ?? []
    expect(frames.some((frame) => frame.function?.includes('bug'))).toBe(true)
    const sent = received.map(({ body }) => body).join('\n')
    for (const leak of [EMAIL, JWT, 'hunter2', 'secret-in-query', 'opos_access']) {
      expect(sent).not.toContain(leak)
    }
  })

  it('sends no error the API expects, and no refusal', async () => {
    await request(app!.getHttpServer()).post('/error-tracking-test/expected').expect(503)
    await request(app!.getHttpServer()).post('/error-tracking-test/refused').expect(400)
    await Sentry.flush(2000)
    expect(events()).toEqual([])
  })

  it('sends an error thrown after the response has started', async () => {
    // The filter destroys the socket, so the client sees the connection break.
    await request(app!.getHttpServer())
      .post('/error-tracking-test/late')
      .catch(() => undefined)
    await Sentry.flush(2000)

    expect(received).toHaveLength(1)
    const [event] = events() as [Sentry.Event]
    expect(event.tags).toMatchObject({ route: 'POST /error-tracking-test/late' })
    expect(event.exception?.values?.[0]?.value).toBe('Late failure')
  })

  it('sends no ERR_HTTP_HEADERS_SENT, which Nest throws replying after the response', async () => {
    await request(app!.getHttpServer())
      .post('/error-tracking-test/headers-sent')
      .catch(() => undefined)
    await Sentry.flush(2000)
    expect(events()).toEqual([])
  })
})
