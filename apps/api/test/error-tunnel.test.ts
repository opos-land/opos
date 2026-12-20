import { type NestExpressApplication } from '@nestjs/platform-express'
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env'
import { createApp } from './app'

const KEY = 'cd'.repeat(16)
const EMAIL = 'anna.nowak@example.com'
const JWT = 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVlLWhlcmU'
const env = loadEnv()

/** An envelope as the browser SDK sends it: its header, then an item header and its payload each. */
function envelope(items: [Record<string, unknown>, unknown][]) {
  const header = {
    event_id: '0123456789abcdef0123456789abcdef',
    sent_at: '2026-12-20T10:00:00.000Z',
    dsn: 'https://opos@errors.invalid/0',
    sdk: { name: 'sentry.javascript.react', version: '11.27.0' },
    trace: { public_key: 'opos', trace_id: 'ab'.repeat(16), user_segment: EMAIL },
  }
  return [header, ...items.flatMap(([item, payload]) => [item, payload])]
    .map((part) => (typeof part === 'string' ? part : JSON.stringify(part)))
    .join('\n')
}

const browserEvent = {
  event_id: '0123456789abcdef0123456789abcdef',
  platform: 'javascript',
  release: 'afcc435f75d2b50ee45b1e9cc353302cfead1dbc',
  request: {
    url: `https://panel.opos.land/zaproszenia#token=${JWT}`,
    headers: { 'User-Agent': 'Mozilla/5.0', Cookie: `opos_access=${JWT}` },
  },
  user: { email: EMAIL, ip_address: '{{auto}}' },
  breadcrumbs: [{ category: 'fetch', data: { url: `/me?email=${EMAIL}` } }],
  exception: {
    values: [
      {
        type: 'TypeError',
        value: `Cannot read properties of undefined (reading 'name') for ${EMAIL}`,
        stacktrace: {
          frames: [{ filename: 'https://panel.opos.land/assets/index-BX3fa2Kd.js', lineno: 1 }],
        },
      },
    ],
  },
}

/** The tracker: what it was sent and the status it answers. */
let tracker: Server
let received: { path: string; auth: string | undefined; body: string }[] = []
let status = 200
let dsn: (project: number) => string

beforeAll(async () => {
  tracker = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const auth = req.headers['x-sentry-auth']
      received.push({
        path: req.url ?? '',
        auth: typeof auth === 'string' ? auth : undefined,
        body: Buffer.concat(chunks).toString('utf8'),
      })
      res.writeHead(status, { 'content-type': 'application/json' }).end('{"id":"x"}')
    })
  })
  tracker.listen(0, '127.0.0.1')
  await once(tracker, 'listening')
  const { port } = tracker.address() as AddressInfo
  dsn = (project) => `http://${KEY}@127.0.0.1:${port}/${project}`
})

beforeEach(() => {
  received = []
  status = 200
})

afterAll(() => {
  tracker.close()
})

/** The API with the tracker's DSNs, and a tight limit of its own where a test needs one. */
async function tunnel(overrides: Record<string, string> = {}): Promise<NestExpressApplication> {
  return createApp({
    ERRORS_DSN_API: dsn(1),
    ERRORS_DSN_PORTAL: dsn(2),
    ERRORS_DSN_PANEL: dsn(3),
    ERRORS_DSN_ADMIN: dsn(4),
    ...overrides,
  })
}

const send = (
  app: NestExpressApplication,
  path: string,
  origin: string | undefined,
  body: string,
) => {
  const req = request(app.getHttpServer())
    .post(path)
    .set('Content-Type', 'text/plain;charset=UTF-8')
  return (origin ? req.set('Origin', origin) : req).send(body)
}

describe('the tunnel of the frontends to the error tracker', () => {
  it("forwards an event to its application's project, scrubbed, with nothing else", async () => {
    const app = await tunnel()
    const body = envelope([
      [{ type: 'event' }, browserEvent],
      [{ type: 'session' }, { sid: 'x', did: EMAIL }],
      [{ type: 'attachment', length: 5, filename: 'a.txt' }, 'hello'],
    ])
    const res = await send(app, '/errors/panel', env.PANEL_URL, body)
      .set('Cookie', `opos_access=${JWT}`)
      .expect(200)
    expect(res.headers['access-control-allow-origin']).toBe(env.PANEL_URL)
    expect(res.headers['access-control-allow-credentials']).toBeUndefined()

    expect(received).toHaveLength(1)
    const [sent] = received as [(typeof received)[number]]
    expect(sent.path).toBe('/api/3/envelope/')
    expect(sent.auth).toContain(`sentry_key=${KEY}`)
    const lines = sent.body.split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(lines).toHaveLength(3)
    expect(lines[0]).toEqual({
      event_id: '0123456789abcdef0123456789abcdef',
      sent_at: '2026-12-20T10:00:00.000Z',
      dsn: dsn(3),
      sdk: { name: 'sentry.javascript.react', version: '11.27.0' },
    })
    expect(lines[1]).toEqual({ type: 'event' })
    expect(lines[2]).toMatchObject({
      environment: env.OPOS_ENV,
      release: 'afcc435f75d2b50ee45b1e9cc353302cfead1dbc',
      request: { url: 'https://panel.opos.land/zaproszenia' },
    })
    expect(lines[2]).not.toHaveProperty('user')
    expect(lines[2]).not.toHaveProperty('breadcrumbs')
    for (const leak of [EMAIL, JWT, 'opos_access', 'Mozilla']) expect(sent.body).not.toContain(leak)
    await app.close()
  })

  it("takes each application's errors from its own origin, and refuses another's", async () => {
    const app = await tunnel()
    const body = envelope([[{ type: 'event' }, browserEvent]])
    await send(app, '/errors/portal', env.PORTAL_URL, body).expect(200)
    await send(app, '/errors/admin', env.ADMIN_URL, body).expect(200)
    await send(app, '/errors/panel', env.PORTAL_URL, body).expect(403)
    await send(app, '/errors/portal', env.ADMIN_URL, body).expect(403)
    expect(received.map(({ path }) => path)).toEqual(['/api/2/envelope/', '/api/4/envelope/'])
    await app.close()
  })

  it('refuses an unknown application, a body that is no envelope, and one too large', async () => {
    const app = await tunnel()
    await send(app, '/errors/api', undefined, envelope([[{ type: 'event' }, browserEvent]])).expect(
      404,
    )
    await send(app, '/errors/panel', env.PANEL_URL, 'not an envelope').expect(400)
    const large = envelope([
      [{ type: 'event' }, { ...browserEvent, extra: { x: 'a'.repeat(300_000) } }],
    ])
    await send(app, '/errors/panel', env.PANEL_URL, large).expect(413)
    await request(app.getHttpServer())
      .post('/errors/panel')
      .set('Content-Type', 'text/plain')
      .set('Origin', env.PANEL_URL)
      .set('Content-Encoding', 'gzip')
      .send('x')
      .expect(415)
    expect(received).toEqual([])
    await app.close()
  })

  it("forwards nothing without an event, and nothing without the tracker's DSN", async () => {
    const app = await tunnel()
    await send(
      app,
      '/errors/panel',
      env.PANEL_URL,
      envelope([[{ type: 'session' }, { sid: 'x' }]]),
    ).expect(200)
    await app.close()
    const off = await tunnel({ ERRORS_DSN_PANEL: '' })
    await send(
      off,
      '/errors/panel',
      env.PANEL_URL,
      envelope([[{ type: 'event' }, browserEvent]]),
    ).expect(204)
    await off.close()
    expect(received).toEqual([])
  })

  it('answers the browser the same when the tracker fails', async () => {
    const app = await tunnel()
    status = 503
    await send(
      app,
      '/errors/panel',
      env.PANEL_URL,
      envelope([[{ type: 'event' }, browserEvent]]),
    ).expect(200)
    expect(received).toHaveLength(1)
    await app.close()
  })

  it('limits each client address apart from the default limit', async () => {
    const app = await tunnel()
    const body = envelope([[{ type: 'session' }, { sid: 'x' }]])
    for (let i = 0; i < 60; i++) await send(app, '/errors/panel', env.PANEL_URL, body).expect(200)
    const res = await send(app, '/errors/panel', env.PANEL_URL, body).expect(429)
    expect(res.headers['retry-after']).toBeDefined()
    await request(app.getHttpServer()).get('/health').expect(200)
    await app.close()
  })

  it('refuses a request with no Origin or a foreign one: the SDK always sends its own', async () => {
    const app = await tunnel()
    const body = envelope([[{ type: 'event' }, browserEvent]])
    for (const origin of [undefined, 'https://evil.example', `${env.PANEL_URL}.evil.example`]) {
      const res = await send(app, '/errors/panel', origin, body).expect(403)
      expect(res.body).toMatchObject({ code: 'request.origin-denied' })
      expect(res.headers['access-control-allow-origin']).toBeUndefined()
    }
    expect(received).toEqual([])
    await app.close()
  })

  it('drops an event whose payload is no JSON, answering as for any other envelope', async () => {
    const app = await tunnel()
    await send(
      app,
      '/errors/panel',
      env.PANEL_URL,
      envelope([[{ type: 'event' }, 'this is not json']]),
    ).expect(200)
    expect(received).toEqual([])
    await app.close()
  })

  it('drops an event whose payload is not an object, with no unhandled rejection', async () => {
    const rejections: unknown[] = []
    const onRejection = (reason: unknown) => rejections.push(reason)
    process.on('unhandledRejection', onRejection)
    const app = await tunnel()
    for (const payload of ['null', '42', '"x"', '[]']) {
      await send(
        app,
        '/errors/panel',
        env.PANEL_URL,
        envelope([[{ type: 'event' }, payload]]),
      ).expect(200)
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
    process.off('unhandledRejection', onRejection)
    expect(rejections).toEqual([])
    expect(received).toEqual([])
    await app.close()
  })

  it('answers an envelope of 190 KB with one hostile unbroken run in good time', async () => {
    const app = await tunnel()
    const body = envelope([
      [{ type: 'event' }, { ...browserEvent, message: 'a'.repeat(190_000), exception: undefined }],
    ])
    const started = performance.now()
    await send(app, '/errors/panel', env.PANEL_URL, body).expect(200)
    expect(performance.now() - started).toBeLessThan(1_000)
    await app.close()
  })

  it('treats a trailing slash as the same path', async () => {
    const app = await tunnel()
    await send(
      app,
      '/errors/panel/',
      env.PANEL_URL,
      envelope([[{ type: 'event' }, browserEvent]]),
    ).expect(200)
    expect(received.map(({ path }) => path)).toEqual(['/api/3/envelope/'])
    await app.close()
  })

  it('leaves a request that is not a POST to the API, which has no such route', async () => {
    const app = await tunnel()
    const res = await request(app.getHttpServer()).get('/errors/panel').expect(404)
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
    expect(received).toEqual([])
    await app.close()
  })

  it("keeps the envelope header's id and time only as short words, and scrubs its sdk", async () => {
    const app = await tunnel()
    const body = envelope([[{ type: 'event' }, browserEvent]]).split('\n')
    body[0] = JSON.stringify({
      event_id: { a: EMAIL },
      sent_at: 'x'.repeat(100_000),
      sdk: { name: 'sentry.javascript.react', version: EMAIL },
    })
    await send(app, '/errors/panel', env.PANEL_URL, body.join('\n')).expect(200)
    const header = JSON.parse(received[0]?.body.split('\n')[0] ?? '{}') as Record<string, unknown>
    expect(header).toEqual({
      dsn: dsn(3),
      sdk: { name: 'sentry.javascript.react', version: '[redacted]' },
    })
    await app.close()
  })

  it('leaves a preflight to the API, which the SDK never needs: text/plain is a simple request', async () => {
    const app = await tunnel()
    const res = await request(app.getHttpServer())
      .options('/errors/panel')
      .set('Origin', env.PANEL_URL)
      .set('Access-Control-Request-Method', 'POST')
    expect(res.status).toBe(204)
    expect(received).toEqual([])
    await app.close()
  })
})
