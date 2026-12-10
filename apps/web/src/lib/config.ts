// Configuración de build. VITE_API_URL se inyecta en tiempo de compilación
// (en Vercel: variable de entorno del proyecto web). Es pública: no lleva secretos.
const apiUrl = import.meta.env.VITE_API_URL

if (!apiUrl) {
  throw new Error('Falta VITE_API_URL: define la URL de la API (ver apps/web/.env.example)')
}

export const config = {
  apiUrl: apiUrl.replace(/\/+$/, ''),
} as const
