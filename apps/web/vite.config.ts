import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // Un build sin URL de API produciría una app rota en producción: se falla antes.
  if (command === 'build' && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL es obligatoria para compilar (ver apps/web/.env.example)')
  }
  return {
    plugins: [react()],
  }
})
