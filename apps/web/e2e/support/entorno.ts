/** Constantes de la pila E2E aislada (no coinciden con las de desarrollo: 3000 / 5173 / petcare360). */
export const API_PORT = 3100
export const WEB_PORT = 5273
export const API_URL = `http://localhost:${API_PORT}/api/v1`
export const WEB_URL = `http://localhost:${WEB_PORT}`

export const DB_NOMBRE = 'petcare360_e2e'
const BASE = process.env.E2E_DB_BASE_URL ?? 'postgres://petcare:petcare@127.0.0.1:5432'
export const E2E_DB_URL = process.env.E2E_DATABASE_URL ?? `${BASE}/${DB_NOMBRE}`
export const DB_ADMIN_URL = `${BASE}/postgres`

export const MAILPIT_SMTP_PORT = Number(process.env.MAILPIT_SMTP_PORT ?? 1025)
// Con 127.0.0.1 y no `localhost`: Docker en Windows no responde en ::1 y cada petición esperaba antes de caer a IPv4.
export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025'

/** Cuentas de demostración del seed (apps/api/db/seed.sql). */
export const DEMO = {
  admin: { correo: 'admin@petcare360.co', contrasena: 'Admin123*', inicio: '/admin' },
  cliente: { correo: 'cliente@demo.co', contrasena: 'Cliente123*', inicio: '/cliente' },
  veterinario: { correo: 'carlos.vet@vetsur.co', contrasena: 'Personal123*', inicio: '/personal' },
  estilista: { correo: 'diana.estetica@vetsur.co', contrasena: 'Personal123*', inicio: '/personal' },
} as const
