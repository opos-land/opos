import { type AddressInfo, connect, createServer, type Socket } from 'node:net'

/** How long the proxy keeps what either side sent before it hands it on: the way there and back. */
const DELAY_MS = 5
/** How long nothing may pass before a run counts as over: longer than a way there and back. */
const QUIET_MS = 40
/** How many runs in a row must count the same before the count stands. */
const SETTLED_RUNS = 3
/** How often a run is repeated at most until its count stands. */
const MAX_RUNS = 12

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Collects what one side sent and hands it on together `DELAY_MS` after its first piece. */
function delayed(deliver: (data: Buffer) => void) {
  const held: Buffer[] = []
  let timer: NodeJS.Timeout | undefined
  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    if (held.length > 0) deliver(Buffer.concat(held.splice(0)))
  }
  return {
    take(chunk: Buffer) {
      held.push(chunk)
      timer ??= setTimeout(flush, DELAY_MS)
    },
    flush,
  }
}

/** The protocol version a session with Postgres starts with: what comes before it has no type. */
const PROTOCOL_3 = 196608

/**
 * Reads the statements out of what the API sends on one connection and hands each to `sent` as
 * it is run: a simple query by its text, a prepared statement by the text it was parsed from.
 */
function statementsOf(sent: (text: string) => void) {
  let rest: Buffer = Buffer.alloc(0)
  let started = false
  const parsed = new Map<string, string>()
  const texts = (body: Buffer, count: number) => {
    const found: string[] = []
    for (let at = 0; found.length < count;) {
      const end = body.indexOf(0, at)
      found.push(body.toString('utf8', at, end))
      at = end + 1
    }
    return found
  }
  return (chunk: Buffer) => {
    rest = Buffer.concat([rest, chunk])
    for (;;) {
      // A message is its type, its length and its body; the length counts itself.
      const head = started ? 1 : 0
      if (rest.length < head + 4) return
      const end = head + rest.readInt32BE(head)
      if (rest.length < end) return
      const type = started ? String.fromCharCode(rest[0]!) : ''
      const body = rest.subarray(head + 4, end)
      if (!started) started = body.readInt32BE(0) === PROTOCOL_3
      else if (type === 'Q') sent(texts(body, 1)[0]!)
      else if (type === 'P') parsed.set(...(texts(body, 2) as [string, string]))
      // Bind names its portal, then the statement it runs.
      else if (type === 'B') sent(parsed.get(texts(body, 2)[1]!) ?? '')
      rest = rest.subarray(end)
    }
  }
}

/**
 * A proxy between the API and the local Postgres that stands in for the distance to a deployed
 * database and counts the round trips. It delays what each side sends by a few milliseconds, and
 * each time it hands Postgres something of the API's while the API waits for no answer on any
 * connection, the API starts to wait once more. Statements sent without waiting for an answer
 * between them count once together, on one connection or on several, as they cost one wait of
 * the network. That count, not the work of a query, is what a request's time is made of; it is
 * the count of one request at a time.
 */
export async function countingProxy(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set')
  const target = new URL(databaseUrl)
  const sockets = new Set<Socket>()
  /** The connections on which the API has sent and not yet got an answer. */
  const waiting = new Set<Socket>()
  let trips = 0
  /** The statements the API ran, in the order they reached the proxy. */
  const ran: string[] = []
  let lastPassed = performance.now()
  const passed = () => (lastPassed = performance.now())

  const server = createServer((client) => {
    const database = connect(Number(target.port), target.hostname)
    for (const socket of [client, database]) {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
    }
    const toDatabase = delayed((data) => {
      if (waiting.size === 0) trips += 1
      waiting.add(client)
      passed()
      database.write(data)
    })
    const toClient = delayed((data) => {
      waiting.delete(client)
      passed()
      client.write(data)
    })
    const read = statementsOf((text) => ran.push(text.trim()))
    client.on('data', (chunk: Buffer) => {
      passed()
      read(chunk)
      toDatabase.take(chunk)
    })
    database.on('data', (chunk: Buffer) => {
      passed()
      toClient.take(chunk)
    })
    const end = (other: Socket, last: { flush: () => void }) => () => {
      if (!other.destroyed) last.flush()
      waiting.delete(client)
      other.destroy()
    }
    client.on('close', end(database, toDatabase)).on('error', end(database, toDatabase))
    database.on('close', end(client, toClient)).on('error', end(client, toClient))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  /** Waits until nothing has passed for a while: the statements of a run have all been answered. */
  const quiet = async () => {
    while (performance.now() - lastPassed < QUIET_MS) await sleep(QUIET_MS)
  }
  const counted = async (run: () => Promise<unknown>) => {
    await quiet()
    const before = trips
    await run()
    await quiet()
    return trips - before
  }

  return {
    /** The same database URL, through the proxy. */
    through(url: string) {
      const proxied = new URL(url)
      proxied.hostname = '127.0.0.1'
      proxied.port = String(port)
      return proxied.toString()
    },
    /**
     * The round trips of one `run`, once its connections are open and its statements prepared: a
     * statement not yet prepared on its connection costs a round trip more, and a pool hands out
     * its open connections in turn, so the run is repeated until `SETTLED_RUNS` in a row count the
     * same. That is more runs than a pool of the test has connections (`POOL_MAX`).
     */
    async roundTrips(run: () => Promise<unknown>) {
      const counts: number[] = []
      while (counts.length < MAX_RUNS) {
        counts.push(await counted(run))
        const last = counts.slice(-SETTLED_RUNS)
        if (last.length === SETTLED_RUNS && last.every((count) => count === last[0])) {
          return last[0]!
        }
      }
      throw new Error(`The round trips of the run never settled: ${counts.join(', ')}`)
    },
    /**
     * The statements of one `run` in the order the API sent them, which is the order Postgres
     * runs them in on a connection: what pins a lock before the read that counts under it. The
     * run comes after another of the same, so that no statement is still to be prepared.
     */
    async statements(run: () => Promise<unknown>) {
      await run()
      await quiet()
      const before = ran.length
      await run()
      await quiet()
      return ran.slice(before)
    },
    async close() {
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

/** The connections a pool of an API behind the proxy holds at most: fewer than `SETTLED_RUNS`. */
export const POOL_MAX = '2'
