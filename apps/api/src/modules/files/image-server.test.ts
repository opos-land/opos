import { afterEach, describe, expect, it, vi } from 'vitest'
import { Slots } from '../../common/http/slots'
import { ImageServer } from './image-server'
import { masterRequest } from './imgproxy'

const env = {
  IMGPROXY_URL: 'http://imgproxy.test',
  IMGPROXY_KEY: Buffer.from('key'),
  IMGPROXY_SALT: Buffer.from('salt'),
}

/** A PNG header of 4 by 4 pixels, all sniff reads. */
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from([0, 0, 0, 13]),
  Buffer.from('IHDR'),
  Buffer.from([0, 0, 0, 4, 0, 0, 0, 4, 8, 6, 0, 0, 0]),
  Buffer.alloc(4),
])

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ImageServer', () => {
  // A decode of a large source takes much of imgproxy's memory: a process sends it no more at once
  // than the slots allow.
  it('asks imgproxy for no more images at once than it has slots', async () => {
    const answers: (() => void)[] = []
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answers.push(() => resolve(new Response(png)))
        }),
    )
    vi.stubGlobal('fetch', fetch)
    const server = new ImageServer(env, 30_000, new Slots(2, 2, 30_000))

    const made = [1, 2, 3].map(() => server.make('s3://source', masterRequest('image/png')))
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetch).toHaveBeenCalledTimes(2)

    answers[0]!()
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
    answers[1]!()
    answers[2]!()
    await expect(Promise.all(made)).resolves.toHaveLength(3)
  })

  it('gives its slot back when imgproxy fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('down'))),
    )
    const server = new ImageServer(env, 30_000, new Slots(1, 1, 100))

    await expect(server.make('s3://a', masterRequest('image/png'))).rejects.toThrow()
    await expect(server.make('s3://b', masterRequest('image/png'))).rejects.toMatchObject({
      code: 'images.unavailable',
    })
  })
})
