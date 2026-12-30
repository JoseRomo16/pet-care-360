import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { concederConsentimientos } from './support/bd'
import { DB_ADMIN_URL, DB_NOMBRE, E2E_DB_URL, MAILPIT_URL } from './support/entorno'

/**
 * Deja la base aislada limpia (crea `petcare360_e2e` si falta, migra desde cero y siembra) y comprueba Mailpit.
 * Solo toca la base E2E: se niega a actuar si el nombre no es el esperado.
 */
export default async function globalSetup() {
  if (new URL(E2E_DB_URL).pathname.slice(1) !== DB_NOMBRE) throw new Error('E2E: la base debe llamarse ' + DB_NOMBRE)

  const admin = new pg.Client({ connectionString: DB_ADMIN_URL })
  await admin.connect()
  try {
    const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NOMBRE])
    if (existe.rowCount === 0) await admin.query(`CREATE DATABASE ${DB_NOMBRE}`)
  } finally {
    await admin.end()
  }

  const api = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../api')
  const env = { ...process.env, DATABASE_URL: E2E_DB_URL, NODE_ENV: 'development' }
  // Con E2E_SIN_REINICIAR=1 la corrida usa la base tal como la dejó la anterior (para comprobar que las pruebas no chocan consigo mismas).
  if (process.env.E2E_SIN_REINICIAR === '1') return comprobarMailpit()
  // db:reset = migrar desde cero + seed (el guard solo admite bases locales).
  execFileSync(process.execPath, ['scripts/migrate.js', '--reset'], { cwd: api, env, stdio: 'pipe' })
  execFileSync(process.execPath, ['scripts/seed.js'], { cwd: api, env, stdio: 'pipe' })

  // Las cuentas de demostración del seed no traen consentimientos: se conceden para que entren directo a su inicio.
  await concederConsentimientos()
  await comprobarMailpit()
}

async function comprobarMailpit() {
  const r = await fetch(`${MAILPIT_URL}/api/v1/info`).catch(() => null)
  if (!r?.ok) throw new Error(`E2E: Mailpit no responde en ${MAILPIT_URL}. Levántalo (docker compose up -d mailpit) — ver e2e/README.md`)
}
