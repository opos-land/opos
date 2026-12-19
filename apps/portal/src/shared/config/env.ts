import { z } from 'zod'

// Build-time addresses: the dev server and the tests fall back to .env.example.
const schema = z.object({
  VITE_API_URL: z.url(),
  /** The panel, where the header leads an account in the team of a convention. */
  VITE_PANEL_URL: z.url(),
  /** The commit the build is of, the release its errors are filed under; unset outside a release. */
  VITE_COMMIT: z.string().min(1).optional(),
})

// Named one by one: Vite inlines what the source names, and the whole object is every VITE_* there is.
export const env = schema.parse({
  VITE_API_URL: import.meta.env.VITE_API_URL as unknown,
  VITE_PANEL_URL: import.meta.env.VITE_PANEL_URL as unknown,
  VITE_COMMIT: (import.meta.env.VITE_COMMIT as unknown) || undefined,
})
