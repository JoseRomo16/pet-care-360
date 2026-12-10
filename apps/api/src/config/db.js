import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export const pool = new Pool({ connectionString: env.databaseUrl });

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
