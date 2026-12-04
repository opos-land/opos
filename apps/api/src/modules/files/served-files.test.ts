import { publicRoute } from '@opos/contract'
import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { Slots } from '../../common/http/slots'
import { servedFileRoutes, servedFileSlots } from './served-files'

const contract = {
  document: publicRoute
    .meta({ servesFile: true })
    .route({ method: 'GET', path: '/documents/{id}' }),
  other: publicRoute.route({ method: 'GET', path: '/other/{id}' }),
}

/** An app whose file route answers once `finish` is called, and counts what runs at once. */
function app(slots: Slots) {
  const server = express()
  server.set('trust proxy', 1)
  const waiting: (() => void)[] = []
  const entered: string[] = []
  let running = 0
  let most = 0
  server.use(servedFileSlots(contract, slots))
  server.get(/.*/, (req, res) => {
    entered.push(req.url)
    running++
    most = Math.max(most, running)
    waiting.push(() => {
      running--
      res.send('file')
    })
  })
  server.use(
    (error: { getStatus?: () => number }, _req: unknown, res: express.Response, _next: unknown) => {
      res.status(error.getStatus?.() ?? 500).end()
    },
  )
  return {
    server,
    running: () => running,
    most: () => most,
    finish: () => waiting.shift()?.(),
    entered,
  }
}

describe('servedFileRoutes', () => {
  it('finds the routes of the contract that serve a file', () => {
    expect(servedFileRoutes(contract)).toEqual([{ method: 'GET', path: '/documents/:id' }])
  })
})

describe('servedFileSlots', () => {
  it('serves no more files at once to one client address than it gives one address', async () => {
    const served = app(new Slots(4, 2, 5000))
    const from = (ip: string) =>
      request(served.server)
        .get('/documents/1')
        .set('X-Forwarded-For', ip)
        .then((res) => res.status)

    const answers = [from('198.51.100.1'), from('198.51.100.1'), from('198.51.100.1')]
    await expect.poll(served.running).toBe(2)
    const other = from('198.51.100.2')
    await expect.poll(served.running).toBe(3)
    while (served.running() > 0 || served.most() < 3) {
      served.finish()
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    expect(await Promise.all([...answers, other])).toEqual([200, 200, 200, 200])
    expect(served.most()).toBe(3)
  })

  it('keeps no slot for a client that left while it waited', async () => {
    const served = app(new Slots(1, 1, 2000))
    const first = request(served.server)
      .get('/documents/1')
      .then((res) => res.status)
    await expect.poll(served.running).toBe(1)
    // A client that leaves while its file waits for the slot.
    const leaving = request(served.server).get('/documents/2').timeout(100)
    await expect(leaving).rejects.toThrow()
    // The server has seen the client go before the slot frees.
    await new Promise((resolve) => setTimeout(resolve, 50))

    served.finish()
    expect(await first).toBe(200)
    const after = request(served.server)
      .get('/documents/3')
      .then((res) => res.status)
    await expect.poll(served.running).toBe(1)
    expect(served.entered).toEqual(['/documents/1', '/documents/3'])
    served.finish()
    expect(await after).toBe(200)
  })

  it('answers 503 to a file that waited too long, and leaves other routes alone', async () => {
    const served = app(new Slots(1, 1, 50))
    const first = request(served.server)
      .get('/documents/1')
      .then((res) => res.status)
    await expect.poll(served.running).toBe(1)

    expect((await request(served.server).get('/documents/2')).status).toBe(503)
    const other = request(served.server)
      .get('/other/1')
      .then((res) => res.status)
    await expect.poll(served.running).toBe(2)
    served.finish()
    served.finish()
    expect(await first).toBe(200)
    expect(await other).toBe(200)
  })
})
