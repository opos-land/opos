import { existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { lingui } from '@lingui/vite-plugin'
import { defineConfig } from 'vitest/config'

const readEnv = (file: string) => (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {})

const STORAGE_TESTS = 'test/files.test.ts'
const SANDBOX_TESTS = 'test/sandbox/**'

/**
 * The test files that write the admin log and count its entries. The log is one for every tenant,
 * so two of them at once would count each other's.
 */
const ADMIN_LOG_TESTS = [
  'test/admin.test.ts',
  'test/admin-profiles.test.ts',
  'test/admin-statistics.test.ts',
]

/**
 * Every worker runs a whole API with connection pools of its own, and the local database serves
 * 100 connections: eight hold about 70 at their busiest, which leaves room for the stack's own and
 * for a running `pnpm local:start`. The tests mostly wait, on sign-ins, locks and expiries, so the
 * run lasts its work divided among the workers, and eight take half the time of four.
 */
const MAX_WORKERS = 8

export default defineConfig({
  // The email messages in @opos/i18n/emails are written with Lingui macros.
  plugins: [
    lingui({
      macroTransform: true,
      configPath: fileURLToPath(import.meta.resolve('@opos/i18n/lingui.config')),
    }),
  ],
  test: {
    env: { ...readEnv('.env.example'), ...readEnv('.env'), NODE_ENV: 'test' },
    // Fails a test whose statements include one described first.
    setupFiles: ['./test/setup.ts'],
    // Frees the slugs of the tenants earlier runs deleted, once a run, before any file. The
    // projects below do not inherit it, so it stays here.
    globalSetup: ['./test/global-setup.ts'],
    // A test signs in through the real stack several times and waits for its email; a hook starts
    // the API.
    testTimeout: 15_000,
    hookTimeout: 30_000,
    // One fewer than the cores, as vitest counts them itself, and never more than MAX_WORKERS.
    // VITEST_MAX_WORKERS replaces it; turbo keeps the pre-push hook's from this task alone.
    maxWorkers: Math.max(1, Math.min(MAX_WORKERS, availableParallelism() - 1)),
    // The tests of file storage sweep the whole bucket as if a day had passed, which would take
    // the bytes of an upload another test is in the middle of: they run once the others are done.
    // The files of the admin log run after them, one at a time. Each has a group of its own
    // rather than a project with `fileParallelism` off, which VITEST_MAX_WORKERS of the pre-push
    // hook would turn back on: two groups never run at once, whatever the workers.
    projects: [
      {
        extends: true,
        test: {
          name: 'api',
          include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
          // The sandbox check calls Stripe itself and runs alone (vitest.sandbox.config.ts).
          exclude: [STORAGE_TESTS, ...ADMIN_LOG_TESTS, SANDBOX_TESTS],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: { name: 'storage', include: [STORAGE_TESTS], sequence: { groupOrder: 1 } },
      },
      ...ADMIN_LOG_TESTS.map((file, index) => ({
        extends: true as const,
        test: {
          name: basename(file, '.test.ts'),
          include: [file],
          sequence: { groupOrder: 2 + index },
        },
      })),
    ],
  },
})
