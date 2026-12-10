import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/setup.global.js',
    // Aísla cada archivo y evita concurrencia entre suites que comparten la BD.
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
