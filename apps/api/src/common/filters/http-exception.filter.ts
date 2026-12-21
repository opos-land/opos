import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common'
import { type ApiError as ApiErrorBody, type ErrorCode } from '@opos/contract'
import { ORPCError, ValidationError } from '@orpc/server'
import { ApiError } from '../errors/api-error'
import { reportError } from '../errors/error-tracking'

const codeByStatus = (status: number): ErrorCode => {
  if (status === 401) return 'session.invalid'
  if (status === 403) return 'permission.denied'
  if (status === 404) return 'request.not-found'
  if (status === 429) return 'request.rate-limited'
  if (status >= 500) return 'server.error'
  return 'request.invalid'
}

/**
 * What an order names is never deleted from under it: its foreign keys do not cascade, so the
 * database refuses the deletion whichever route tried, and however late the order was placed.
 */
const catalogInUse = { status: 409, code: 'catalog.in-use', message: 'An order holds it' } as const
const consentInUse = {
  status: 409,
  code: 'consent.in-use',
  message: 'An order accepted it',
} as const

/** Database constraints whose violation is the client's business, by constraint name. */
const constraintErrors: Record<
  string,
  { status: number; code: ErrorCode; message: string; params?: ApiErrorBody['params'] }
> = {
  editions_ends_after_start: {
    status: 400,
    code: 'request.invalid',
    message: 'endsAt must be after startsAt',
    params: { field: 'endsAt' },
  },
  program_item_likes_account_fk: {
    status: 401,
    code: 'session.invalid',
    message: 'The account no longer exists',
  },
  program_item_likes_program_item_fk: {
    status: 404,
    code: 'request.not-found',
    message: 'Unknown programme item',
  },
  program_items_ends_after_start: {
    status: 400,
    code: 'request.invalid',
    message: 'endsAt must be after startsAt',
    params: { field: 'endsAt' },
  },
  // Tiers of one ticket type that overlap, written past the check of their route.
  ticket_type_price_tiers_no_overlap: {
    status: 422,
    code: 'ticket-type.tiers-overlap',
    message: 'Two price tiers overlap',
  },
  // A discount code an order used is ended, never deleted.
  orders_discount_code_fk: {
    status: 409,
    code: 'discount-code.in-use',
    message: 'An order used the discount code',
  },
  discount_codes_edition_code_unique: {
    status: 409,
    code: 'discount-code.taken',
    message: 'Another discount code of the edition has the code',
  },
  order_lines_ticket_type_fk: catalogInUse,
  order_lines_add_on_fk: catalogInUse,
  order_lines_item_fk: catalogInUse,
  order_lines_variant_fk: catalogInUse,
  order_custom_field_answers_field_fk: catalogInUse,
  order_consents_consent_fk: consentInUse,
  order_consents_version_fk: consentInUse,
  editions_slug_format: {
    status: 400,
    code: 'request.invalid',
    message: 'slug may contain only lowercase letters, digits and hyphens, 1 to 40 characters',
    params: { field: 'slug' },
  },
  tenant_memberships_head_never_expires: {
    status: 400,
    code: 'request.invalid',
    message: 'A head membership never expires',
    params: { field: 'expiresAt' },
  },
  tenant_memberships_at_least_one_head: {
    status: 409,
    code: 'membership.last-head',
    message: 'A tenant must keep at least one head',
  },
  editions_tenant_slug_unique: {
    status: 409,
    code: 'edition.slug-taken',
    message: 'The tenant already has an edition with this slug',
  },
  tenant_memberships_account_tenant_unique: {
    status: 409,
    code: 'member.exists',
    message: 'The account already holds a membership in this tenant',
  },
  accepted_invitations_tenant_jti_unique: {
    status: 409,
    code: 'invitation.used',
    message: 'The invitation has been accepted already',
  },
  invitations_tenant_email_unique: {
    status: 409,
    code: 'invitation.pending',
    message: 'The address holds a pending invitation already',
  },
  tenants_at_least_one_head: {
    status: 409,
    code: 'membership.last-head',
    message: 'A tenant must be created with a head',
  },
}

/**
 * The Postgres error behind an exception: drizzle wraps query errors in `cause`, and a Postgres
 * error is the one that carries a `severity`, so a Node error such as EPIPE is never taken.
 */
function postgresError(
  exception: unknown,
): { code?: unknown; constraint_name?: unknown } | undefined {
  let current: unknown = exception
  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth++) {
    if (typeof (current as { severity?: unknown }).severity === 'string') {
      return current
    }
    current = (current as { cause?: unknown }).cause
  }
  return undefined
}

/** The constraint a Postgres error behind an exception names. */
export function postgresConstraint(exception: unknown): string | undefined {
  const name = postgresError(exception)?.constraint_name
  return typeof name === 'string' ? name : undefined
}

/** The SQLSTATE of a Postgres error behind an exception. */
export function postgresCode(exception: unknown): string | undefined {
  const code = postgresError(exception)?.code
  return typeof code === 'string' ? code : undefined
}

/**
 * The errors Postgres ends a transaction with so that another goes on, by SQLSTATE: one of two
 * that waited for each other, and one it could not put in an order with the rest. All of it is
 * rolled back, and the same request passes once it is sent again.
 */
const gaveWayErrors: Record<string, string> = {
  '40001': 'serialization_failure',
  '40P01': 'deadlock_detected',
}

/** The name of the Postgres error behind a transaction that gave way to another, if it is one. */
export function gaveWay(exception: unknown): string | undefined {
  const code = postgresCode(exception)
  return code === undefined ? undefined : gaveWayErrors[code]
}

/**
 * The first invalid field of an input oRPC refused. Every route takes the detailed input, so a path
 * starts with params, query or body and the field is below it; an unknown key names itself.
 */
function validationError(error: ValidationError): ApiErrorBody {
  const issue = error.issues[0] as
    { message: string; code?: string; keys?: string[]; path?: readonly unknown[] } | undefined
  const path = (issue?.path ?? [])
    .slice(1)
    .map((segment) =>
      typeof segment === 'object' && segment !== null && 'key' in segment
        ? String(segment.key)
        : String(segment),
    )
  const field = issue?.code === 'unrecognized_keys' ? issue.keys?.[0] : path.join('.') || undefined
  return {
    code: 'request.invalid',
    params: field ? { field } : undefined,
    message: issue?.message ?? 'Invalid request',
  }
}

/** Maps anything thrown while handling a request onto the API's error schema. */
export function toErrorResponse(exception: unknown): {
  status: number
  body: ApiErrorBody
  headers?: Record<string, string>
} {
  // Deferred constraint triggers fire at COMMIT, after the handler already chose a 2xx.
  const constraint = postgresConstraint(exception)
  const known = constraint ? constraintErrors[constraint] : undefined
  if (known) {
    const { status, code, message, params } = known
    return { status, body: { code, params, message } }
  }
  // Busy for a moment, as a write that waited too long for its tenant: the client sends it again.
  if (gaveWay(exception)) {
    return {
      status: 503,
      body: { code: 'request.busy', message: 'The transaction gave way to another' },
      headers: { 'Retry-After': '1' },
    }
  }

  if (exception instanceof ApiError) {
    const { code, params, message, headers } = exception
    return { status: exception.getStatus(), body: { code, params, message }, headers }
  }
  if (exception instanceof ORPCError) {
    const cause: unknown = exception.cause
    if (exception.code === 'BAD_REQUEST' && cause instanceof ValidationError) {
      return { status: 400, body: validationError(cause) }
    }
    // A 5xx carries internals (an output that failed its schema, for one); only the log gets them.
    const status = exception.status
    const message = status >= 500 ? 'Internal server error' : exception.message
    return { status, body: { code: codeByStatus(status), message } }
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus()
    const message = status >= 500 ? 'Internal server error' : exception.message
    return { status, body: { code: codeByStatus(status), message } }
  }
  // Errors from Express itself, e.g. a body that is not valid JSON, carry their own 4xx status.
  const status = (exception as { status?: unknown } | null)?.status
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { status, body: { code: codeByStatus(status), message: 'Invalid request' } }
  }
  return { status: 500, body: { code: 'server.error', message: 'Internal server error' } }
}

/**
 * The request a log line is about: its method and path. The query stays out, as it may carry a
 * token; the path holds identifiers alone.
 */
function routeOf(host: ArgumentsHost): string {
  const http = host.switchToHttp() as Partial<ReturnType<ArgumentsHost['switchToHttp']>>
  const request = http.getRequest?.<
    { method?: string; originalUrl?: string; url?: string } | undefined
  >()
  const path = (request?.originalUrl ?? request?.url ?? '').split('?')[0]
  return `${request?.method ?? '?'} ${path || '?'}`
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<{
      headersSent: boolean
      writableEnded: boolean
      destroy(): void
      setHeader(name: string, value: string): void
      status(code: number): { json(body: unknown): void }
    }>()
    // The response is out already. Nest replies once more after oRPC has answered, which throws
    // ERR_HTTP_HEADERS_SENT on a 204; anything else is a real error after the response started.
    if (response.headersSent) {
      if ((exception as { code?: unknown } | null)?.code !== 'ERR_HTTP_HEADERS_SENT') {
        this.logger.error(exception)
        reportError(exception, routeOf(host))
      }
      if (!response.writableEnded) response.destroy()
      return
    }
    const { status, body, headers } = toErrorResponse(exception)
    const warn = (line: string) => this.logger.warn(`${routeOf(host)}: ${line}`)
    if (status >= 500) {
      const ended = gaveWay(exception)
      // The error itself holds the query and what it was sent with: the log gets its name alone.
      if (ended) warn(`A transaction gave way to another: ${ended}`)
      else if (exception instanceof ApiError && exception.expected) {
        warn(exception.logLine)
      } else {
        // An error nobody foresaw: logged whole, and sent to the error tracker, scrubbed.
        this.logger.error(exception)
        reportError(exception, routeOf(host))
      }
    } else if (exception instanceof ApiError && exception.flags.reason) {
      // A refusal whose reason the client is not told, such as what a payment provider answered.
      warn(exception.logLine)
    }
    for (const [name, value] of Object.entries(headers ?? {})) response.setHeader(name, value)
    response.status(status).json(body)
  }
}
