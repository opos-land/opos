// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The build writes a debug ID into each bundle and its map, which the error tracker matches a
// stack trace by, and sends nothing to Sentry: no upload, no release, no telemetry
// (docs/adr/0195-upload-the-frontends-source-maps-from-inside-the-cluster.md).

const config = readFileSync(join(import.meta.dirname, '../../vite.config.ts'), 'utf8')

describe('the build of the source maps', () => {
  it('writes the maps with their debug IDs', () => {
    expect(config).toMatch(/build: \{ sourcemap: true \}/)
    expect(config).toMatch(/sentryVitePlugin\(\{/)
    expect(config).toMatch(/sourcemaps: \{ upload: false \}/)
  })

  it('sends nothing to Sentry', () => {
    expect(config).toMatch(/telemetry: false/)
    expect(config).toMatch(/release: \{ inject: false, create: false, finalize: false \}/)
    expect(config).not.toMatch(/authToken|SENTRY_/)
  })
})
