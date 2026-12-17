import { freeRetiredTestSlugsWhereLocal } from '@opos/db/test-slugs'
import { type TestProject } from 'vitest/node'

// Before a run, the slugs of the tenants earlier runs deleted, which would otherwise only grow:
// those tenantWithHead draws and those of the admin's tests. The environment is the one the tests
// read, `test.env` of vitest.config.ts, which the workers alone receive.
export default async function setup(project: TestProject) {
  await freeRetiredTestSlugsWhereLocal(project.config.env, ['api', 'new', 'moved'])
}
