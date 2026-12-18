import { defineConfig } from 'vitest/config'

/**
 * The check of Stripe's answers against the sandbox kept for CI, apart from every other test: it
 * calls Stripe with the key of STRIPE_SANDBOX_KEY and needs no stack, so it reads no .env and no
 * setup of the API tests. A BLIK timeout keeps a test waiting at Stripe for over a minute.
 */
export default defineConfig({
  test: {
    name: 'stripe-sandbox',
    include: ['test/sandbox/**/*.test.ts'],
    env: { NODE_ENV: 'test' },
    testTimeout: 180_000,
  },
})
