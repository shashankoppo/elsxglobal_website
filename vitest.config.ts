import { defineConfig } from 'vitest/config';
import path from 'path';

const dbGuardOn = process.env.TEST_DB_GUARD === '1';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Playwright specs live under e2e/ — never collect them in Vitest (W0.3 completes the split).
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: [
      'node_modules/**',
      'e2e/**',
      '**/*.spec.ts', // Playwright-style specs if any slip under tests/
      // DB-guarded suites need the compose harness (A1). CI runs via test-db-harness.mjs.
      ...(dbGuardOn
        ? []
        : [
            'tests/invariants/order-claim.test.ts',
            'tests/invariants/outbox-claim-db.test.ts',
            'tests/invariants/ag-persist-db.test.ts',
            'tests/invariants/tenant-rls-db.test.ts',
            'tests/billing/strict-order-claim-db.test.ts',
          ]),
    ],
    env: dbGuardOn
      ? {
          // Harness supplies real JWT keys via process.env — do not stub over them.
        }
      : {
          // Stub env vars so Supabase client modules load without crashing.
          // These are non-functional test values — no real Supabase calls are made.
          NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
          NEXT_PUBLIC_SUPABASE_ANON_KEY:
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InRlc3QifQ.test-stub',
          SUPABASE_SERVICE_ROLE_KEY:
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoidGVzdCJ9.test-stub',
        },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});
