import { type ContractMeta, uploadBodyLimit } from '@opos/contract'
import { type AnyContractRouter, type AnySchema, isContractProcedure } from '@orpc/contract'
import express, { type RequestHandler } from 'express'
import { fileTooLarge } from './errors'
import { type AdmitUpload } from './upload-admission'
import { noteUploadInput } from './upload-input'

/**
 * The method, Express path, largest file and input schema of every route of the contract marked as
 * taking a file.
 */
export function uploadRoutes(
  router: AnyContractRouter,
): { method: string; path: string; maxSize: number; input?: AnySchema }[] {
  return Object.values(router).flatMap((value: AnyContractRouter) => {
    if (!isContractProcedure(value)) return uploadRoutes(value)
    const meta = value['~orpc'].meta as ContractMeta
    if (!meta.takesFile) return []
    const { method = 'GET', path = '/' } = value['~orpc'].route
    return [
      {
        method,
        path: path.replace(/\{(\w+)\}/g, ':$1'),
        maxSize: meta.takesFile.maxSize,
        input: value['~orpc'].inputSchema as AnySchema | undefined,
      },
    ]
  })
}

/** The JSON parser of an upload of up to `maxSize` bytes: what that file needs, never inflated. */
function uploadParser(maxSize: number): RequestHandler {
  const json = express.json({ limit: uploadBodyLimit(maxSize), inflate: false })
  return (req, res, next) =>
    json(req, res, (error?: unknown) => {
      const tooLarge = (error as { type?: unknown } | undefined)?.type === 'entity.too.large'
      next(tooLarge ? fileTooLarge() : error)
    })
}

/**
 * The JSON body of a route that takes a file, up to what the largest file it takes needs as base64,
 * MAX_UPLOAD_BODY at most (docs/specs/0012-file-storage.md), read only once `admit` let it in. It
 * runs before the default parser, which then leaves the parsed body alone; every other route keeps
 * the default limit.
 */
export function uploadBodyParser(router: AnyContractRouter, admit: AdmitUpload): RequestHandler {
  const routes = express.Router()
  for (const { method, path, maxSize, input } of uploadRoutes(router)) {
    const parse = uploadParser(maxSize)
    // Under every method, not the route's own alone: a router answers OPTIONS itself for a path
    // it holds no handler of that method for, and the preflight of an upload would end here,
    // before CORS names who may send it.
    routes.all(path, async (req, res, next) => {
      if (req.method !== method) {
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
        release = await admit(req, left.signal)
      } catch (error) {
        if (left.signal.aborted) return
        // The body stays unread: the connection ends with the answer instead of reading it first.
        res.setHeader('Connection', 'close')
        next(error)
        return
      }
      if (left.signal.aborted) {
        release()
        return
      }
      noteUploadInput(req, input)
      parse(req, res, next)
    })
  }
  return routes
}
