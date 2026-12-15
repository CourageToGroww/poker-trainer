import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: '../wrangler.toml' },
      miniflare: {
        // Deal the next Hand at once so tests need not wait.
        bindings: { HAND_PAUSE_MS: '0', ALLOWED_ORIGINS: 'http://localhost:5173' },
      },
    }),
  ],
  test: {
    include: ['test/**/*.test.ts'],
  },
});
