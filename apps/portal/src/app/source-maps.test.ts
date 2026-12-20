// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadConfigFromFile } from 'vite'
import { describe, expect, it } from 'vitest'

// The build writes a debug ID into each bundle and its map, which the error tracker matches a
// stack trace by, and sends nothing to Sentry: no upload, no release, no telemetry
// (docs/adr/0195-upload-the-frontends-source-maps-from-inside-the-cluster.md).

const root = join(import.meta.dirname, '../..')
const loaded = await loadConfigFromFile({ command: 'build', mode: 'production' }, undefined, root)
// The plugin's options are not readable from the resolved plugin, so they are read from the source.
const source = readFileSync(join(root, 'vite.config.ts'), 'utf8')

describe('the build of the source maps', () => {
  it('writes the maps, with the debug IDs of the Sentry plugin', () => {
    const plugins = (loaded?.config.plugins ?? [])
      .flat()
      .map((plugin) => (plugin as { name: string }).name)
    expect(loaded?.config.build?.sourcemap).toBe(true)
    expect(plugins).toContain('sentry-vite-plugin')
  })

  it('sends nothing to Sentry', () => {
    expect(source).toMatch(/sourcemaps: \{ upload: false \}/)
    expect(source).toMatch(/telemetry: false/)
    expect(source).toMatch(/release: \{ inject: false, create: false, finalize: false \}/)
    expect(source).not.toMatch(/authToken|SENTRY_/)
  })
})
