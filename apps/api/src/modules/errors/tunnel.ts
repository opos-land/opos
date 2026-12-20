import { Logger } from '@nestjs/common'
import { normalizeIp } from '@nestjs/throttler'
import { type Event } from '@sentry/node'
import express, { type NextFunction, type Request, type Response } from 'express'
import { ApiError } from '../../common/errors/api-error'
import { keptField, scrubEvent, scrubValue } from '../../common/errors/scrub'
import {
  APPLICATIONS,
  type Application,
  applicationFromOrigin,
} from '../../common/http/application'
import { type RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { type Env } from '../../config/env'
import { type Envelope, parseEnvelope, serializeEnvelope } from './envelope'

/** The largest envelope a frontend may send: an error with its stack, never an attachment. */
export const TUNNEL_BODY_LIMIT = 200 * 1024
/** How long the tracker has to take an envelope. */
const FORWARD_TIMEOUT_MS = 5_000

const PATH = /^\/errors\/([^/]+)\/?$/

const DSN_OF: Record<Application, keyof Env> = {
  portal: 'ERRORS_DSN_PORTAL',
  panel: 'ERRORS_DSN_PANEL',
  admin: 'ERRORS_DSN_ADMIN',
}

/** The fields of an envelope's header that reach the tracker: no trace context, which names users. */
const HEADER_FIELDS = ['event_id', 'sent_at', 'sdk'] as const

const parseBody = express.raw({ type: () => true, limit: TUNNEL_BODY_LIMIT, inflate: false })

const refuse = (res: Response, status: number, code: string, message: string) => {
  res.status(status).json({ code, message })
}

/** The project's ingest address and the key the tracker checks, from its DSN. */
function ingestOf(dsn: string) {
  const url = new URL(dsn)
  const project = url.pathname.replace(/^\/+|\/+$/g, '')
  return { url: `${url.protocol}//${url.host}/api/${project}/envelope/`, key: url.username }
}

/**
 * The envelope as the tracker may keep it: its events alone, each scrubbed as the API's own are,
 * under the project's DSN and this environment's name; null when it holds no event.
 */
function forwarded(envelope: Envelope, dsn: string, environment: string): Envelope | null {
  const items = envelope.items.flatMap(({ header, payload }) => {
    if (header.type !== 'event') return []
    let parsed: unknown
    try {
      parsed = JSON.parse(payload.toString('utf8'))
    } catch {
      return []
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return []
    const event = parsed as Event
    const scrubbed = { ...scrubEvent(event), environment }
    return [{ header: { type: 'event' }, payload: Buffer.from(JSON.stringify(scrubbed), 'utf8') }]
  })
  if (items.length === 0) return null
  const header: Record<string, unknown> = { dsn }
  for (const field of HEADER_FIELDS) {
    const value = envelope.header[field]
    const kept = field === 'sdk' ? scrubValue(value) : keptField(value)
    if (kept !== undefined) header[field] = kept
  }
  return { header, items }
}

/**
 * `POST /errors/{app}`: the tunnel the portal, the panel and the admin application send their
 * errors through to the error tracker
 * (docs/adr/0194-send-the-frontends-errors-through-a-tunnel-on-the-api.md). It is answered here,
 * before the rules of the API's routes, none of which it needs: it reads no cookie and no
 * `Authorization` and acts as no one, takes the SDK's `text/plain` envelope, and answers the
 * browser nothing of what the tracker said. An application's origin reaches its own path alone;
 * each client address has a limit of its own.
 */
export function errorTunnel(env: Env, limiter: Pick<RouteRateLimiter, 'consume'>) {
  const logger = new Logger('ErrorTunnel')
  return (req: Request, res: Response, next: NextFunction) => {
    const match = req.method === 'POST' ? PATH.exec(req.path) : null
    if (!match) {
      next()
      return
    }
    const name = match[1] ?? ''
    handle(req, res, name).catch((error: unknown) => {
      logger.warn(`POST /errors/${name}: the tunnel failed: ${(error as Error | undefined)?.name}`)
      if (!res.headersSent) refuse(res, 400, 'request.invalid', 'An error report could not be read')
      else res.end()
    })
  }

  async function handle(req: Request, res: Response, name: string) {
    const route = `POST /errors/${name}`
    const app = APPLICATIONS.find((candidate) => candidate === name)
    if (!app) {
      refuse(res, 404, 'request.not-found', 'No such application')
      return
    }
    // The SDK always sends its application's own Origin on its cross-origin POST.
    if (applicationFromOrigin(req.headers.origin, env) !== app) {
      refuse(res, 403, 'request.origin-denied', 'An application reports its own errors alone')
      return
    }
    // Simple CORS, without credentials: the browser sends no cookie, and none is read.
    res.setHeader('Access-Control-Allow-Origin', String(req.headers.origin))
    try {
      await limiter.consume('errorReports', `ip:${normalizeIp(String(req.ip))}`)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      for (const [header, value] of Object.entries(error.headers ?? {})) {
        res.setHeader(header, value)
      }
      refuse(res, error.getStatus(), error.code, error.message)
      return
    }
    const body = await new Promise<Buffer | { status: number; message: string }>((resolve) => {
      parseBody(req, res, (error?: unknown) => {
        const failure = error as { status?: number; type?: string } | undefined
        if (failure?.type === 'entity.too.large') {
          resolve({ status: 413, message: 'An error report is too large' })
        } else if (failure?.type === 'encoding.unsupported') {
          resolve({ status: 415, message: 'An error report must not be compressed' })
        } else if (failure) {
          resolve({ status: 400, message: 'An error report could not be read' })
        } else {
          resolve(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0))
        }
      })
    })
    if (!Buffer.isBuffer(body)) {
      refuse(res, body.status, 'request.invalid', body.message)
      return
    }
    const envelope = parseEnvelope(body)
    if (!envelope) {
      refuse(res, 400, 'request.invalid', 'An error report must be an envelope')
      return
    }
    const dsn = env[DSN_OF[app]]
    if (typeof dsn !== 'string') {
      res.status(204).end()
      return
    }
    const outgoing = forwarded(envelope, dsn, env.OPOS_ENV)
    if (outgoing) {
      const ingest = ingestOf(dsn)
      try {
        const answer = await fetch(ingest.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-sentry-envelope',
            'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${ingest.key}, sentry_client=opos-tunnel/1`,
          },
          body: serializeEnvelope(outgoing),
          signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
        })
        if (!answer.ok) logger.warn(`${route}: the error tracker answered ${answer.status}`)
      } catch (error) {
        logger.warn(`${route}: the error tracker could not be reached: ${(error as Error).name}`)
      }
    }
    res.status(200).json({})
  }
}
