interface Request {
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface Response {
  status(code: number): { json(body: unknown): void }
}

function hasBody(req: Request) {
  const length = Number(req.headers['content-length'] ?? 0)
  return req.headers['transfer-encoding'] !== undefined || length > 0
}

function refuse(res: Response, message: string) {
  res.status(415).json({ code: 'request.invalid', message })
}

/**
 * A request body must be JSON, and sent as it is. Express parses JSON before routing, within its
 * size limit; any other body oRPC would read from the stream itself, with no limit, inside the
 * tenant transaction. The headers decide, so the body is never read: the type as the parsers read
 * it, which trim a space and a tab around it and nothing else, and no compression, which would
 * make a small body a large one.
 */
export function requireJsonBody(req: Request, res: Response, next: () => void) {
  if (hasBody(req)) {
    if (!/^application\/json[ \t]*(;|$)/i.test(String(req.headers['content-type'] ?? ''))) {
      refuse(res, 'A request body must be application/json')
      return
    }
    if (!/^[ \t]*identity[ \t]*$/i.test(String(req.headers['content-encoding'] ?? 'identity'))) {
      refuse(res, 'A request body must not be compressed')
      return
    }
  }
  next()
}

/**
 * After the parsers: a body they left unread is refused, whatever let it past requireJsonBody, so
 * that oRPC never reads one itself.
 */
export function requireParsedBody(req: Request, res: Response, next: () => void) {
  if (hasBody(req) && req.body === undefined) {
    refuse(res, 'A request body must be application/json')
    return
  }
  next()
}
