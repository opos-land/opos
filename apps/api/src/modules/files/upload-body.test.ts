import { gzipSync } from 'node:zlib'
import { MAX_FILE_SIZE, MAX_UPLOAD_BODY, tenantRoute } from '@opos/contract'
import express from 'express'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { uploadRoutes, uploadBodyParser } from './upload-body'

const contract = {
  pictures: {
    add: tenantRoute
      .meta({ takesFile: { maxSize: MAX_FILE_SIZE } })
      .route({ method: 'POST', path: '/editions/{editionId}/pictures' })
      .input(z.object({ params: z.object({ editionId: z.uuid() }) })),
    list: tenantRoute.route({ method: 'GET', path: '/editions/{editionId}/pictures' }),
  },
  logo: tenantRoute
    .meta({ takesFile: { maxSize: 1024 * 1024 } })
    .route({ method: 'PUT', path: '/logo' }),
  other: tenantRoute.route({ method: 'POST', path: '/other' }),
}

/** An app with the upload parser, then the default JSON parser, echoing the body's size. */
function app() {
  const server = express()
  server.use(uploadBodyParser(contract, admitAll))
  server.use(express.json())
  server.post(/.*/, (req, res) => {
    res.json({ length: JSON.stringify(req.body).length })
  })
  server.use(
    (
      error: { status?: number; code?: string },
      _req: unknown,
      res: express.Response,
      _next: unknown,
    ) => {
      res.status(error.status ?? 500).json({ code: error.code ?? 'other' })
    },
  )
  return server
}

const admitAll = () => Promise.resolve(() => undefined)

const body = (bytes: number) => ({ file: { data: 'A'.repeat(bytes) } })

describe('uploadRoutes', () => {
  it('finds the routes of the contract that take a file', () => {
    expect(uploadRoutes(contract)).toEqual([
      {
        method: 'POST',
        path: '/editions/:editionId/pictures',
        maxSize: MAX_FILE_SIZE,
        input: contract.pictures.add['~orpc'].inputSchema,
      },
      { method: 'PUT', path: '/logo', maxSize: 1024 * 1024, input: undefined },
    ])
  })
})

describe('uploadBodyParser', () => {
  it('takes a JSON body of a file of 15 MB on a route that takes a file', async () => {
    const response = await request(app())
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .send(body(Math.ceil((15 * 1024 * 1024) / 3) * 4))
    expect(response.status).toBe(200)
  })

  it('refuses a body above its limit on a route that takes a file as a file too large', async () => {
    const response = await request(app())
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .send(body(MAX_UPLOAD_BODY + 1))
    expect(response.status).toBe(413)
    expect(response.body).toEqual({ code: 'file.too-large' })
  })

  it('limits the body of a route to what the largest file it takes needs', async () => {
    const server = app()
    server.put(/.*/, (_req, res) => {
      res.sendStatus(204)
    })
    const fits = await request(server)
      .put('/logo')
      .send(body(Math.ceil((1024 * 1024) / 3) * 4))
    const above = await request(server)
      .put('/logo')
      .send(body(3 * 1024 * 1024))

    expect(fits.status).toBe(204)
    expect(above.status).toBe(413)
    expect(above.body).toEqual({ code: 'file.too-large' })
  })

  it('reads a body only once admitted, and gives its slot back when the answer ends', async () => {
    const release = vi.fn()
    const server = express()
    server.use(uploadBodyParser(contract, () => Promise.resolve(release)))
    server.post(/.*/, (req, res) => {
      res.json({ parsed: req.body !== undefined, released: release.mock.calls.length })
    })

    const response = await request(server)
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .send(body(16))

    expect(response.body).toEqual({ parsed: true, released: 0 })
    await vi.waitFor(() => expect(release).toHaveBeenCalledOnce())
  })

  it('gives back at once a slot granted to a client that left while it waited', async () => {
    const release = vi.fn()
    let grant!: () => void
    const server = express()
    server.use(
      uploadBodyParser(contract, () => new Promise((resolve) => (grant = () => resolve(release)))),
    )
    server.post(/.*/, (_req, res) => {
      res.sendStatus(204)
    })

    const leaving = request(server)
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .send(body(16))
      .timeout(100)
    await expect(leaving).rejects.toThrow()
    // The server has seen the client go before the slot comes.
    await new Promise((resolve) => setTimeout(resolve, 50))
    grant()

    await vi.waitFor(() => expect(release).toHaveBeenCalledOnce())
  })

  it('answers a refused upload without reading its body, and closes the connection', async () => {
    const server = express()
    server.use(
      uploadBodyParser(contract, () => Promise.reject(Object.assign(new Error(), { status: 401 }))),
    )
    server.use(
      (error: { status: number }, req: express.Request, res: express.Response, _next: unknown) => {
        res.status(error.status).json({ read: req.body !== undefined })
      },
    )

    const response = await request(server)
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .send(body(16))

    expect(response.status).toBe(401)
    expect(response.body).toEqual({ read: false })
    expect(response.headers.connection).toBe('close')
  })

  it('inflates no compressed body, which could grow past its limit only once inflated', async () => {
    const response = await request(app())
      .post('/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(gzipSync(JSON.stringify(body(1024))))
    expect(response.status).toBe(415)
  })

  // A router answers OPTIONS itself for a path it holds a route of: the preflight of an upload
  // would end there, before CORS says who may send it.
  it('leaves the preflight of a route that takes a file to what follows', async () => {
    const server = express()
    server.use(uploadBodyParser(contract, admitAll))
    server.options(/.*/, (_req, res) => {
      res.set('x-answered-by', 'cors').sendStatus(204)
    })

    const response = await request(server).options(
      '/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures',
    )

    expect(response.status).toBe(204)
    expect(response.headers['x-answered-by']).toBe('cors')
  })

  it('parses no body of another method on the path of a route that takes a file', async () => {
    const server = express()
    server.use(uploadBodyParser(contract, admitAll))
    server.get(/.*/, (req, res) => {
      res.json({ parsed: req.body !== undefined })
    })

    const response = await request(server).get(
      '/editions/7a1e6b56-2c3f-4d55-9a2e-1f0b7c3d9e10/pictures',
    )

    expect(response.body).toEqual({ parsed: false })
  })

  it('leaves every other route its default limit', async () => {
    const response = await request(app())
      .post('/other')
      .send(body(200 * 1024))
    expect(response.status).toBe(413)
    expect(response.body).toEqual({ code: 'other' })
  })
})
