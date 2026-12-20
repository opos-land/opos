import { lingui } from '@lingui/vite-plugin'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import svgr from 'vite-plugin-svgr'
import { devEnvDefaults, devServerAddress } from './env.config.ts'

export default defineConfig(({ command, mode }) => {
  const root = import.meta.dirname
  // OPOS_* sets the dev server only; the bundle still gets VITE_* alone (envPrefix).
  const env = loadEnv(mode, root, ['VITE_', 'OPOS_'])
  const defaults = command === 'serve' ? devEnvDefaults(root) : {}
  const missing = Object.entries(defaults).filter(([key]) => env[key] === undefined)

  return {
    plugins: [
      react(),
      lingui({ macroTransform: true }),
      svgr(),
      tailwindcss(),
      // A debug ID in each bundle and its map, which the error tracker matches a stack trace by.
      // The maps are uploaded from inside the cluster, never from a build, and nothing goes to
      // Sentry (docs/adr/0196-upload-the-frontends-source-maps-from-inside-the-cluster.md).
      sentryVitePlugin({
        telemetry: false,
        sourcemaps: { upload: false },
        release: { inject: false, create: false, finalize: false },
      }),
    ],
    // `@/` from tsconfig.json: the import alias of the shadcn/ui components.
    resolve: { tsconfigPaths: true },
    define: Object.fromEntries(
      missing.map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)]),
    ),
    server: { ...devServerAddress(env), strictPort: true },
    build: { sourcemap: true },
  }
})
