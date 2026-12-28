import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globalSetup: ['src/test/global-setup.ts'],
    setupFiles: ['src/test/setup.ts'],
    // Each file runs its own in-memory Postgres. More than a few at once is slower, not faster.
    maxWorkers: 3,
    hookTimeout: 60_000,
    testTimeout: 15_000,
    // Dummy values. Tests never reach a real database or service.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
      BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-1234',
      BETTER_AUTH_URL: 'http://localhost:3109',
      ENCRYPTION_KEY: '0'.repeat(64),
      APP_URL: 'http://localhost:3109',
      THIRDNOD_URL: 'http://localhost:3000',
      THIRDNOD_PAYMENT_API_SECRET: 'test-secret-test-secret-test-secret-1234',
      R2_ACCOUNT_ID: 'test',
      R2_ACCESS_KEY_ID: 'test',
      R2_SECRET_ACCESS_KEY: 'test',
      R2_BUCKET: 'test',
      R2_PUBLIC_URL: 'http://localhost:9000',
    },
  },
})
