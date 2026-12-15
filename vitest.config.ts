import { defineConfig } from 'vitest/config';

// Pure TypeScript tests (engine, protocol). Worker tests use worker/vitest.config.ts.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
