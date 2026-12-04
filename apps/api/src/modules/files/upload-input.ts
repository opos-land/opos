import { type AnySchema } from '@orpc/contract'
import { ORPCError, ValidationError } from '@orpc/server'

interface UploadRequest {
  params: Record<string, string | undefined>
  query?: unknown
  headers: unknown
  body?: unknown
}

/** The input schema of the contract route each parsed upload was sent to. */
const inputs = new WeakMap<object, AnySchema>()

/** Notes the input schema of the route `req` was parsed for, which judges it before its file is stored. */
export function noteUploadInput(req: object, schema: AnySchema | undefined) {
  if (schema) inputs.set(req, schema)
}

/**
 * Refuses an upload whose input its route would refuse, before its file is stored: otherwise the
 * bytes of a request that fails after them lie in the bucket, counted against no limit, until the
 * sweep. The input is the detailed one oRPC hands the route, and a refusal is the one oRPC answers.
 */
export async function judgeUploadInput(req: UploadRequest) {
  const schema = inputs.get(req)
  if (!schema) return
  const input = { params: req.params, query: req.query ?? {}, headers: req.headers, body: req.body }
  const result = await schema['~standard'].validate(input)
  if (result.issues) {
    throw new ORPCError('BAD_REQUEST', {
      cause: new ValidationError({
        message: 'Input validation failed',
        issues: result.issues,
        data: input,
      }),
    })
  }
}
