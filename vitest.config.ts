import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 60000,
    // On this Windows laptop the default 'forks' workers sometimes fail to start
    // ("failed to find the runner"); threads work every time.
    pool: 'threads',
  },
});
