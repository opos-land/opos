import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { contract, type ContractMeta } from '@opos/contract'
import { type AnyContractRouter, isContractProcedure } from '@orpc/contract'
import { describe, expect, it } from 'vitest'

// The API answers the portal's origin only on the routes the contract marks `portal`: the portal
// shares its session with the panel, and no page of it reaches a route of the panel
// (docs/ARCHITECTURE.md, Sessions and sign-in). A screen calling another route would be answered
// 403 in the browser alone, so the sources are read here: every route they call through the
// client carries the mark, and every marked route is one they call or address. A client taken
// apart into variables is not followed: call a route as a path from the client.

const SRC = join(import.meta.dirname, '..')

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.tsx?$/.test(file) && !file.includes('.test.'),
)

// A call through the client names its route as a path of the contract after a dot:
// `tenantApi(slug).public.shop.queryOptions()`, `accountClient.auth.signIn()`.
const CALL = new RegExp(String.raw`\.(${Object.keys(contract).join('|')})((?:\.[A-Za-z]\w*)+)`, 'g')

/** The route the names lead to, as far as they follow the contract; none when they leave it. */
function routeNamed(names: string[]): string | undefined {
  let node: AnyContractRouter | undefined = contract
  const walked: string[] = []
  for (const name of names) {
    if (node === undefined || isContractProcedure(node)) break
    node = (node as Record<string, AnyContractRouter | undefined>)[name]
    walked.push(name)
  }
  return node !== undefined && isContractProcedure(node) ? walked.join('.') : undefined
}

const isMarked = (route: string) => {
  const procedure = route
    .split('.')
    .reduce<AnyContractRouter>(
      (node, name) => (node as Record<string, AnyContractRouter>)[name]!,
      contract,
    )
  return isContractProcedure(procedure) && (procedure['~orpc'].meta as ContractMeta).portal === true
}

const called = sources.flatMap((file) => {
  // A chain broken over lines is one chain.
  const source = readFileSync(join(SRC, file), 'utf8').replace(/\s*\.\s*/g, '.')
  return [...source.matchAll(CALL)].flatMap(([, first, rest]) => {
    const route = routeNamed([first!, ...rest!.slice(1).split('.')])
    return route === undefined ? [] : [[file, route] as [string, string]]
  })
})

/**
 * The marked routes no screen calls through the client: the files a page names as the address of
 * a picture or a link, by the word of their path, and the refresh the client sends by itself.
 */
const addressed: Record<string, string> = {
  'auth.refresh': '/auth/refresh',
  'public.logoFile': 'logo-files',
  'public.documentVersion': 'document-versions',
  'public.merchandiseFile': 'merchandise-files',
  'public.addOnFile': 'add-on-files',
  'public.partnerFile': 'partner-files',
  'public.avatarFile': 'avatar-files',
}

const marked = (router: AnyContractRouter, prefix = ''): string[] =>
  Object.entries(router).flatMap(([key, value]: [string, AnyContractRouter]) =>
    isContractProcedure(value)
      ? (value['~orpc'].meta as ContractMeta).portal === true
        ? [`${prefix}${key}`]
        : []
      : marked(value, `${prefix}${key}.`),
  )

// What a browser runs: the server beside the portal sends no Origin.
const browserSources = sources
  .filter((file) => !file.startsWith('server/'))
  .map((file) => readFileSync(join(SRC, file), 'utf8'))

describe("the routes the portal's screens call", () => {
  it('are found', () => {
    expect(new Set(called.map(([, route]) => route)).size).toBeGreaterThan(40)
  })

  it.each(called)('%s calls %s, which the contract marks for the portal', (_, route) => {
    expect(isMarked(route)).toBe(true)
  })

  // A mark ahead of its screen opens a route to the portal's origin that nothing there needs.
  it.each(marked(contract))(
    '%s is marked for the portal and a screen calls or addresses it',
    (route) => {
      const calledHere = called.some(
        ([file, name]) => name === route && !file.startsWith('server/'),
      )
      const word = addressed[route]
      const addressedHere =
        word !== undefined && browserSources.some((source) => source.includes(word))

      expect(calledHere || addressedHere).toBe(true)
    },
  )

  it('names as addressed only routes the contract marks', () => {
    expect(marked(contract)).toEqual(expect.arrayContaining(Object.keys(addressed)))
  })
})
