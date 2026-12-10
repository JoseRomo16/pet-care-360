import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // Un build sin URL de API produciría una app rota en producción: se falla antes.
  if (command === 'build' && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL es obligatoria para compilar (ver apps/web/.env.example)')
  }
  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script', // registerSW.js externo: compatible con CSP script-src 'self'
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'PetCare 360°',
          short_name: 'PetCare 360',
          description: 'Servicios integrales para mascotas a domicilio: consultas, vacunas, baño y paseos.',
          lang: 'es-CO',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#FBFCFD',
          theme_color: '#1F3B57',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Solo el shell estático. Los datos de la API (otro origen) nunca se guardan en caché:
          // contienen información personal y deben estar siempre al día.
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
        },
      }),
    ],
  }
})
