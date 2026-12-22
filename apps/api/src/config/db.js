import pg from 'pg';
import { env } from './env.js';

const { Pool, types } = pg;

// DATE (OID 1082) se entrega tal cual ('YYYY-MM-DD'). Por defecto `pg` lo convierte en
// un Date a medianoche de la zona del servidor, y al serializarlo a JSON en UTC puede
// correrse un día (p. ej. en Vercel). Una fecha de calendario no tiene zona horaria.
types.setTypeParser(1082, (valor) => valor);

/**
 * Quita los parámetros ssl* de la URL: en `pg`, los de la cadena de conexión
 * sobrescriben la opción `ssl`, y `sslmode=require` exigiría verificar contra las CA
 * públicas (Supabase usa su propia CA). La política SSL se define solo en sslConfig().
 */
function sinParametrosSsl(url) {
  try {
    const u = new URL(url);
    ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'].forEach((k) => u.searchParams.delete(k));
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * SSL obligatorio en producción, siempre verificando el servidor contra la CA del
 * proveedor (env.js garantiza que exista cuando dbSsl está activo).
 */
function sslConfig() {
  if (!env.dbSsl) return undefined;
  return { ca: env.dbCaCert, rejectUnauthorized: true };
}

// Pool único a nivel de módulo: en serverless se reutiliza entre invocaciones de la
// misma instancia. `max` bajo porque el pooler de transacciones multiplexa.
export const pool = new Pool({
  connectionString: sinParametrosSsl(env.databaseUrl),
  ssl: sslConfig(),
  max: env.dbPoolMax,
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS) || 10_000, // las pruebas E2E lo suben: reabrir conexiones en Docker/Windows a veces tarda segundos
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  // Un error en un cliente inactivo no debe tumbar el proceso.
  console.error('[db] error inesperado en cliente inactivo', err.message);
});

/** Ejecuta una consulta parametrizada contra el pool. */
export function query(text, params) {
  return pool.query(text, params);
}

/**
 * Ejecuta `fn(client)` dentro de una transacción.
 * Hace COMMIT si resuelve y ROLLBACK si lanza; siempre libera el client.
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
