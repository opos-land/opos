import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Unit tests sit next to the file they test.
    include: ['src/**/*.test.ts'],
  },
})
