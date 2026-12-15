import { type AddressInfo, connect, createServer, type Socket } from 'node:net'

/**
 * A proxy in front of the database that counts the round trips a client waits for: each time the
 * client sends something after it got an answer, it has waited once. What it sends without waiting
 * in between counts once together.
 */
export async function flightCounter(databaseUrl: string) {
  const target = new URL(databaseUrl)
  const sockets = new Set<Socket>()
  let flights = 0
  const server = createServer((client) => {
    const database = connect(Number(target.port || 5432), target.hostname)
    for (const socket of [client, database]) {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
      socket.on('error', () => {})
    }
    let answered = true
    client.on('data', (chunk: Buffer) => {
      if (answered) flights += 1
      answered = false
      database.write(chunk)
    })
    database.on('data', (chunk: Buffer) => {
      answered = true
      client.write(chunk)
    })
    client.on('close', () => database.destroy())
    database.on('close', () => client.destroy())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const proxied = new URL(databaseUrl)
  proxied.hostname = '127.0.0.1'
  proxied.port = String((server.address() as AddressInfo).port)
  return {
    /** The same database URL, through the proxy. */
    url: proxied.toString(),
    /** The round trips `run` waits for. */
    async count(run: () => Promise<unknown>) {
      const before = flights
      await run()
      return flights - before
    },
    async close() {
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
