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
 * Splits what one side sends into whole messages and hands each to `take` with its type: a
 * message is its type, its length and its body, and the length counts itself. A message sent
 * before `typed` holds has no type.
 */
function messagesOf(typed: () => boolean, take: (type: string, message: Buffer) => void) {
  let rest: Buffer = Buffer.alloc(0)
  return (chunk: Buffer) => {
    rest = Buffer.concat([rest, chunk])
    for (;;) {
      const head = typed() ? 1 : 0
      if (rest.length < head + 4) return
      const end = head + rest.readInt32BE(head)
      if (rest.length < end) return
      const message = rest.subarray(0, end)
      rest = rest.subarray(end)
      take(head ? String.fromCharCode(message[0]!) : '', message)
    }
  }
}

/**
 * Names the statement a message of the API runs, among the messages it sends on one connection:
 * a simple query by its text, one of the extended protocol by the text it was parsed from;
 * undefined for a message that runs none.
 */
function statementsOf() {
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
  return (type: string, body: Buffer): string | undefined => {
    if (type === 'Q') return texts(body, 1)[0]!
    if (type === 'P') parsed.set(...(texts(body, 2) as [string, string]))
    // Bind names its portal, then the statement it runs.
    if (type === 'B') return parsed.get(texts(body, 2)[1]!) ?? ''
    return undefined
  }
}

/**
 * A statement to hold back at: what follows it, or the statement itself too when `itself`.
 * `held` is handed what lets the rest go on.
 */
interface Hold {
  at: RegExp
  itself: boolean
  held: (release: () => void) => void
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

  /** The hold of the next statement that matches it, on whichever connection. */
  let hold: Hold | undefined

  const server = createServer((client) => {
    // The port postgres.js takes: the URL's, else PGPORT, else Postgres's own.
    const database = connect(Number(target.port || process.env.PGPORT || 5432), target.hostname)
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
    let started = false
    /** How often Postgres is still to say it is ready: for the startup, each Sync, each query. */
    let owed = 0
    /** The hold a statement sent here matched, with what is kept back once it is sent whole. */
    let holding: { hold: Hold; kept?: [string, Buffer][]; told?: boolean } | undefined
    const forward = (type: string, message: Buffer) => {
      if (type === 'S' || type === 'Q') owed += 1
      toDatabase.take(message)
    }
    const release = () => {
      const kept = holding?.kept ?? []
      holding = undefined
      for (const [type, message] of kept) forward(type, message)
    }
    // Once everything sent so far is answered, a statement held behind with it, the hold is told.
    const tell = () => {
      if (owed === 0 && holding?.kept && !holding.told) {
        holding.told = true
        holding.hold.held(release)
      }
    }
    const named = statementsOf()
    const fromClient = messagesOf(
      () => started,
      (type, message) => {
        const body = message.subarray(type ? 5 : 4)
        if (!type) {
          started = body.readInt32BE(0) === PROTOCOL_3
          if (started) owed += 1
        }
        const text = named(type, body)
        if (text !== undefined) {
          ran.push(text.trim())
          if (hold?.at.test(text)) {
            holding = hold.itself ? { hold, kept: [] } : { hold }
            hold = undefined
          }
        }
        if (holding?.kept) {
          holding.kept.push([type, message])
          // Held from the statement itself, it may be all that is still to be answered.
          tell()
          return
        }
        forward(type, message)
        // What follows the statement's Sync, or the simple query itself, is kept back.
        if (holding && (type === 'S' || type === 'Q')) holding.kept = []
      },
    )
    // Of what Postgres answers, only that it is ready again is read, from the startup on: what
    // comes before it is no message of the protocol.
    const fromDatabase = messagesOf(
      () => true,
      (type) => {
        if (type !== 'Z') return
        owed -= 1
        tell()
      },
    )
    client.on('data', (chunk: Buffer) => {
      passed()
      fromClient(chunk)
    })
    database.on('data', (chunk: Buffer) => {
      passed()
      if (started) fromDatabase(chunk)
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

  /** What `run` answers with what it sends held back at `at` while `meanwhile` runs. */
  const heldAt = async <T>(
    at: RegExp,
    itself: boolean,
    run: () => Promise<T>,
    meanwhile: () => Promise<unknown>,
  ) => {
    const reached = new Promise<() => void>((held) => {
      hold = { at, itself, held }
    })
    const running = run()
    const release = await Promise.race([reached, running.then(() => undefined)]).finally(
      () => (hold = undefined),
    )
    if (!release) throw new Error(`No statement matched ${String(at)}`)
    try {
      await meanwhile()
    } finally {
      release()
    }
    return running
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
     * The round trips of one `run`, once its connections are open: a pool opens a connection when
     * it needs one more, which costs round trips of its own, and hands out its open connections in
     * turn, so the run is repeated until `SETTLED_RUNS` in a row count the same. That is more runs
     * than a pool of the test has connections (`POOL_MAX`).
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
     * run comes after another of the same, so that what opening a connection sends is behind it.
     */
    async statements(run: () => Promise<unknown>) {
      await run()
      await quiet()
      const before = ran.length
      await run()
      await quiet()
      return ran.slice(before)
    },
    /**
     * What `run` answers when a change lands between two of its statements. Statements sent
     * together run one after the other, each in a snapshot of its own, so what another
     * transaction commits meanwhile may fall between any two: here it falls behind the first that
     * matches `after`, for certain. What the API sends behind that statement is held back until
     * the statement is answered and `meanwhile`, which commits on a connection of its own, is
     * done. Throws when `run` sends no such statement.
     */
    between<T>(after: RegExp, run: () => Promise<T>, meanwhile: () => Promise<unknown>) {
      return heldAt(after, false, run, meanwhile)
    },
    /**
     * What `run` answers when a change lands right before one of its statements: before the
     * first that matches `statement`, for certain. That statement and what the API sends behind
     * it are held back until what it sent before is answered and `meanwhile`, which commits on a
     * connection of its own, is done. Throws when `run` sends no such statement.
     */
    before<T>(statement: RegExp, run: () => Promise<T>, meanwhile: () => Promise<unknown>) {
      return heldAt(statement, true, run, meanwhile)
    },
    async close() {
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

/** The connections a pool of an API behind the proxy holds at most: fewer than `SETTLED_RUNS`. */
export const POOL_MAX = '2'
