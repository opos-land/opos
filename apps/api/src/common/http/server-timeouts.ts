import { type Server } from 'node:http'

/**
 * How long the API waits for a client: the headers of a request, the whole request with its body,
 * and a connection on which nothing moves, such as one whose client stopped reading an answer.
 * Node waits on the last for ever by default, holding the answer in memory meanwhile. The request
 * allows an upload of 15 MB over a slow link; nothing the API does goes quiet for as long.
 */
export function applyServerTimeouts(server: Server) {
  server.headersTimeout = 20_000
  server.requestTimeout = 120_000
  server.timeout = 120_000
}
