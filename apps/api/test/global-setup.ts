import { freeRetiredTestSlugsWhereLocal } from '@opos/db/test-slugs'
import { type TestProject } from 'vitest/node'
import { SLUG_PREFIXES } from './slugs'

// Before a run, the slugs of the tenants earlier runs deleted, which would otherwise only grow.
// The environment is the one the tests
// read, `test.env` of vitest.config.ts, which the workers alone receive.
export default async function setup(project: TestProject) {
  await freeRetiredTestSlugsWhereLocal(project.config.env, Object.values(SLUG_PREFIXES))
}
