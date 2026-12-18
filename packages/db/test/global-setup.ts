import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { migrationDb } from '../src/client'
import { migrationUrl } from '../src/migration-url'
import { freeRetiredTestSlugsWhereLocal } from '../src/test-slugs'
import { SLUG_PREFIX } from './slugs'

export default async function setup() {
  const db = migrationDb(migrationUrl())
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) })
  } finally {
    await db.$client.end()
  }
  // The slugs of the tenants earlier runs deleted, which would otherwise only grow.
  await freeRetiredTestSlugsWhereLocal(process.env, [SLUG_PREFIX])
}
