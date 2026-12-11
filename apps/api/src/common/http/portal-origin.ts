import { type ContractMeta } from '@opos/contract'
import { type AnyContractRouter, isContractProcedure } from '@orpc/contract'
import { type ApplicationUrls, applicationFromOrigin } from './application'

export interface PortalRoute {
  method: string
  /** The path as the contract writes it, a parameter as `{name}`. */
  path: string
}

/** The method and path of every route of the contract marked `portal`. */
export function portalRoutes(router: AnyContractRouter): PortalRoute[] {
  return Object.values(router).flatMap((value: AnyContractRouter) => {
    if (!isContractProcedure(value)) return portalRoutes(value)
    if (!(value['~orpc'].meta as ContractMeta).portal) return []
    const { method = 'GET', path = '/' } = value['~orpc'].route
    return [{ method, path }]
  })
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The path with each parameter standing for one segment that is not empty, and nothing more. */
const pattern = (path: string) =>
  new RegExp(
    `^${path
      .split(/\{\w+\}/)
      .map(literal)
      .join('[^/]+')}$`,
  )

interface Request {
  method?: string
  /** The path without the query, as Express gives it. */
  path?: string
  headers: Record<string, string | string[] | undefined>
}

interface Response {
  status(code: number): { json(body: unknown): void }
}

/**
 * A request from the portal's origin reaches the routes the contract marks `portal`, and nothing
 * else: `403` `request.origin-denied`. The portal shares its session with the panel, and its
 * pages show what conventions write and run the trackers a visitor consented to: a flaw in one of
 * them opens no route of the panel, whoever is signed in (docs/ARCHITECTURE.md, Sessions and
 * sign-in). The path is matched as the contract writes it, so a spelling the router would still
 * take, another case or a trailing slash, is refused rather than let by.
 */
export const restrictPortalOrigin = (env: ApplicationUrls, routes: PortalRoute[]) => {
  const reached = new Map<string, RegExp[]>()
  for (const { method, path } of routes) {
    reached.set(method, [...(reached.get(method) ?? []), pattern(path)])
  }
  return (req: Request, res: Response, next: () => void) => {
    const method = req.method === 'HEAD' ? 'GET' : (req.method ?? '')
    const path = req.path ?? ''
    if (
      applicationFromOrigin(req.headers.origin, env) !== 'portal' ||
      // A preflight carries no credentials and names the route it asks about.
      method === 'OPTIONS' ||
      reached.get(method)?.some((route) => route.test(path))
    ) {
      next()
      return
    }
    res.status(403).json({
      code: 'request.origin-denied',
      message: 'The portal cannot call this route',
    })
  }
}
