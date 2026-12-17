import { freeRetiredTestSlugsWhereLocal } from '@opos/db/test-slugs'
import { SLUG_PREFIX } from './slugs'
import { apiEnv } from './stack'

// Before a run, the slugs of the scenario tenants earlier runs deleted, which would otherwise only
// grow, on the database of the API under test.
export default async function globalSetup() {
  await freeRetiredTestSlugsWhereLocal(apiEnv, [SLUG_PREFIX])
}
