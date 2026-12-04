import { type ContractMeta } from '@opos/contract'
import { type AnyContractRouter, isContractProcedure } from '@orpc/contract'
import { normalizeIp } from '@nestjs/throttler'
import express, { type RequestHandler } from 'express'
import { Slots } from '../../common/http/slots'

/** How many files one process serves at once, in all and to one client address. */
export const SERVED_FILE_SLOTS = 24
export const SERVED_FILE_SLOTS_PER_ADDRESS = 6
/** How long a file waits for a slot before it is answered 503. */
export const SERVED_FILE_WAIT_MS = 10_000

/** The method and Express path of every route of the contract marked as serving a file. */
export function servedFileRoutes(router: AnyContractRouter): { method: string; path: string }[] {
  return Object.values(router).flatMap((value: AnyContractRouter) => {
    if (!isContractProcedure(value)) return servedFileRoutes(value)
    const meta = value['~orpc'].meta as ContractMeta
    if (!meta.servesFile) return []
    const { method = 'GET', path = '/' } = value['~orpc'].route
    return [{ method, path: path.replace(/\{(\w+)\}/g, ':$1') }]
  })
}

/**
 * Holds a slot of its client address for every request of a route that serves a file, until its
 * answer ends. A file is held whole in memory until its client has read it, so the files a process
 * serves at once, and to one address, are a few: a client that stops reading holds a slot until
 * the server's timeout ends its connection.
 */
export function servedFileSlots(
  router: AnyContractRouter,
  slots = new Slots(
    SERVED_FILE_SLOTS,
    SERVED_FILE_SLOTS_PER_ADDRESS,
    SERVED_FILE_WAIT_MS,
    'files served',
  ),
): RequestHandler {
  const routes = express.Router()
  for (const { method, path } of servedFileRoutes(router)) {
    routes.all(path, async (req, res, next) => {
      if (req.method !== method && !(method === 'GET' && req.method === 'HEAD')) {
        next()
        return
      }
      // The answer's end gives the slot back, or gives the wait up when the client left first.
      const left = new AbortController()
      let release: (() => void) | undefined
      res.once('close', () => {
        left.abort()
        release?.()
      })
      try {
        release = await slots.take(normalizeIp(String(req.ip)), left.signal)
      } catch (error) {
        if (!left.signal.aborted) next(error)
        return
      }
      if (left.signal.aborted) release()
      else next()
    })
  }
  return routes
}
