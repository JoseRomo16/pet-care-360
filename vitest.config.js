import { defineConfig } from 'vitest/config';

// Garantiza el entorno de pruebas antes de cargar cualquier módulo (config env,
// rate limit y logger dependen de NODE_ENV).
process.env.NODE_ENV = 'test';

export default defineConfig({
  test: {
    globalSetup: './tests/setup.global.js',
    env: { NODE_ENV: 'test' },
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
