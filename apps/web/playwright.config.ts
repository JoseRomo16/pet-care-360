import { defineConfig, devices } from '@playwright/test'
import { API_PORT, API_URL, E2E_DB_URL, MAILPIT_SMTP_PORT, WEB_PORT, WEB_URL } from './e2e/support/entorno'

const enCI = !!process.env.CI

/**
 * Pruebas E2E en navegador contra una pila AISLADA: base `petcare360_e2e`, API en :3100 y web en :5273.
 * Nunca toca la base ni los servidores de desarrollo (:3000 / :5173). Ver e2e/README.md.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  workers: enCI ? 2 : 2,
  retries: enCI ? 1 : 0,
  forbidOnly: enCI,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: enCI ? [['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL: WEB_URL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    {
      name: 'movil',
      // Pixel 7 emulado (Chromium): solo los flujos críticos del cliente.
      testMatch: ['**/registro.spec.ts', '**/cliente.spec.ts', '**/recuperacion.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: [
    {
      // API aislada. SMTP real hacia Mailpit; límites relajados solo con E2E_SIN_LIMITES (ignorado en producción).
      command: 'node src/server.js',
      cwd: '../api',
      url: `${API_URL}/health`,
      reuseExistingServer: !enCI,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        DATABASE_URL: E2E_DB_URL,
        JWT_SECRET: 'e2e-secreto-solo-para-pruebas-locales',
        BCRYPT_ROUNDS: '4',
        CORS_ORIGIN: WEB_URL,
        APP_URL: WEB_URL,
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(MAILPIT_SMTP_PORT),
        PAGOS_PROVEEDOR: 'simulada',
        E2E_SIN_LIMITES: '1',
        // La prueba del calendario anual adelanta el reloj del navegador: la sesión no debe vencer por eso.
        ...(process.env.E2E_ANUAL ? { JWT_EXPIRES: '500d' } : {}),
        DB_IDLE_TIMEOUT_MS: '600000',
      },
    },
    {
      // Build de producción + preview (estable y rápido de servir; el dev server recompila módulos bajo carga y vuelve flaky).
      // Sale a dist-e2e para no pisar el dist/ de nadie. Si ya hay uno en :5273 se reutiliza (reconstrúyelo si cambias la web).
      command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${WEB_PORT} --strictPort --host localhost`,
      url: WEB_URL,
      reuseExistingServer: !enCI,
      timeout: 240_000,
      env: { VITE_API_URL: API_URL },
    },
  ],
})
