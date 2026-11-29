import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// SENSITIVE: this test guards the one read that crosses tenants into what a tenant sells and what
// its orders hold, past row security (docs/ARCHITECTURE.md, Tenant isolation;
// docs/adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md). listedTicketSales is an
// exception for the list of editions alone, and it answers rows that are not public as they
// stand, so nothing else may call it.
// - Never add a file to the list below, raise the count, skip or delete this test to make a change
//   pass: a failure here says the change gives the exception a second caller.
// - Stop and tell the user so, plainly, before anything else; go on only after a clear yes to
//   that very change, which also gets a decision record superseding 0112.

const SOURCES = join(import.meta.dirname, '../..')

const sources = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sources(path)
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : []
  })

describe('the cross-tenant read of ticket sales', () => {
  it('is named by the service that holds it and by the list of editions, and by nothing else', () => {
    const naming = sources(SOURCES)
      .filter((path) => readFileSync(path, 'utf8').includes('listedTicketSales'))
      .map((path) => relative(SOURCES, path))
      .sort()

    expect(naming).toEqual([
      'common/database/global-db.service.ts',
      'modules/public/public.controller.ts',
    ])
  })

  it('is called once', () => {
    const calls = sources(SOURCES).flatMap(
      (path) => readFileSync(path, 'utf8').match(/\.listedTicketSales\(/g) ?? [],
    )

    expect(calls).toHaveLength(1)
  })
})
