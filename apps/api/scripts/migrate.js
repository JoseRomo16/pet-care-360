// Ejecuta las migraciones SQL de db/migrations en orden alfabético.
//   node scripts/migrate.js          → aplica migraciones
//   node scripts/migrate.js --reset  → recrea el esquema public y luego migra
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool, closePool } from '../src/config/db.js';
import { exigirBaseLocal } from './guard.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'db', 'migrations');

async function main() {
  const reset = process.argv.includes('--reset');
  if (reset) {
    exigirBaseLocal('db:reset (DROP SCHEMA public)');
    console.log('[migrate] recreando esquema public…');
    await pool.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  }
  // Registro de migraciones aplicadas: hace db:migrate idempotente.
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    archivo TEXT PRIMARY KEY, aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const aplicadas = new Set(
    (await pool.query('SELECT archivo FROM schema_migrations')).rows.map((r) => r.archivo),
  );

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  let nuevas = 0;
  for (const file of files) {
    if (aplicadas.has(file)) { console.log(`[migrate] ${file} … ya aplicada`); continue; }
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    process.stdout.write(`[migrate] ${file} … `);
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations (archivo) VALUES ($1)', [file]);
    nuevas += 1;
    console.log('ok');
  }
  console.log(`[migrate] ${nuevas} migración(es) nueva(s) aplicada(s) de ${files.length}.`);
}

main()
  .catch((err) => {
    console.error('[migrate] error:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
