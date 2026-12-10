// Ejecuta las migraciones SQL de db/migrations en orden alfabético.
//   node scripts/migrate.js          → aplica migraciones
//   node scripts/migrate.js --reset  → recrea el esquema public y luego migra
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool, closePool } from '../src/config/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'db', 'migrations');

async function main() {
  const reset = process.argv.includes('--reset');
  if (reset) {
    console.log('[migrate] recreando esquema public…');
    await pool.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  }
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    process.stdout.write(`[migrate] ${file} … `);
    await pool.query(sql);
    console.log('ok');
  }
  console.log(`[migrate] ${files.length} migración(es) aplicada(s).`);
}

main()
  .catch((err) => {
    console.error('[migrate] error:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
