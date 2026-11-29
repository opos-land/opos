import postgres from 'postgres'

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]']
const REMOTE_ENVS = ['dev', 'production']

/** Every host on the loopback interface, or OPOS_ENV dev or production. Names the host, not the URL. */
function requireReachable(name: string, hosts: string[], env: NodeJS.ProcessEnv): void {
  if (REMOTE_ENVS.includes(env.OPOS_ENV ?? '')) return
  const remote = hosts.find((host) => !LOOPBACK_HOSTS.includes(host))
  if (remote === undefined) return
  throw new Error(
    `${name} names the remote host ${remote}; OPOS_ENV must be dev or production to reach it`,
  )
}

/** A host of Supavisor, Supabase's shared pooler, and the port of its session mode. */
const SUPAVISOR_HOST = /^aws-\d+-[a-z]+-[a-z]+-\d+\.pooler\.supabase\.com$/i
const SESSION_PORT = '5432'

/**
 * On a deployed environment, a database URL reaches the project through Supavisor's session mode,
 * with TLS verified against Supabase's CA, which the images hand Node through NODE_EXTRA_CA_CERTS
 * (docs/adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md). Elsewhere,
 * and on the loopback interface, the URL passes untouched. A refusal names the variable, never a
 * part of the URL.
 */
export function verifiedTls(
  name: string,
  url: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const environment = env.OPOS_ENV ?? ''
  if (!REMOTE_ENVS.includes(environment)) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error(`${name} is not a URL`)
  }
  // A connection that never leaves the machine has nothing to verify, as the local stack's when a
  // test runs a script as dev
  if (databaseHosts(url).every((host) => LOOPBACK_HOSTS.includes(host))) return url
  if (parsed.searchParams.get('sslmode') !== 'verify-full') {
    throw new Error(`${name} must ask for sslmode=verify-full on OPOS_ENV ${environment}`)
  }
  // Every host and port of a host list, as postgres.js reads them; a client opens nothing until
  // its first query
  const { host, port } = postgres(url).options
  // The direct connection is IPv6 alone on a Free project, and the transaction mode forbids the
  // prepared statements postgres.js makes
  if (
    !host.every((name) => SUPAVISOR_HOST.test(name)) ||
    !port.every((p) => String(p) === SESSION_PORT)
  ) {
    throw new Error(
      `${name} must name Supavisor's session mode, port 5432 of an aws-N-<region>.pooler.supabase.com host, on OPOS_ENV ${environment}`,
    )
  }
  if (!env.NODE_EXTRA_CA_CERTS) {
    throw new Error(
      `NODE_EXTRA_CA_CERTS must name the project's CA certificate on OPOS_ENV ${environment}`,
    )
  }
  return url
}

/** The URL of a service a db:* script reaches with `fetch`, so `new URL` reads its host as `fetch` does. */
export function reachableUrl(
  name: string,
  value: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  let host: string
  try {
    host = new URL(value).hostname
  } catch {
    throw new Error(`${name} is not a URL`)
  }
  requireReachable(name, [host], env)
  return value
}

/**
 * Every host postgres.js would use for `url`, a host list and `PGHOST` for a URL naming none
 * included, asked of postgres.js itself: a client opens nothing until its first query. It cuts each
 * host at its first `:`, so `new URL` names a single IPv6 address, which comes back as `[` or `[2001`.
 */
function databaseHosts(url: string): string[] {
  const { host } = postgres(url).options
  return host.length === 1 && host[0]?.startsWith('[') ? [new URL(url).hostname] : host
}

/**
 * The URL of the postgres role, through which every db:* script connects. It has no
 * default, and a host off the loopback interface needs the OPOS_ENV of its environment, so a
 * script never reaches a hosted project by accident; there it connects as `verifiedTls` asks.
 */
export function migrationUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_MIGRATION_URL?.trim()
  if (!url) throw new Error('DATABASE_MIGRATION_URL is not set; run pnpm stack:init')
  // postgres.js cuts the authority at its first @ and `new URL` at its last: with two, the guard and
  // the clients could read different hosts. The sentence repeats no part of the URL.
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(url)?.[1] ?? ''
  if (authority.split('@').length > 2) {
    throw new Error(
      'DATABASE_MIGRATION_URL holds more than one @ in its authority; percent-encode an @ in the password as %40',
    )
  }
  let hosts: string[]
  try {
    hosts = databaseHosts(url)
  } catch {
    throw new Error('DATABASE_MIGRATION_URL is not a URL')
  }
  requireReachable('DATABASE_MIGRATION_URL', hosts, env)
  return verifiedTls('DATABASE_MIGRATION_URL', url, env)
}
