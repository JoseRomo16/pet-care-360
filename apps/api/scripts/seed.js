// Carga db/seed.sql (datos de ejemplo para desarrollo/demostración).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool, closePool } from '../src/config/db.js';
import { exigirBaseLocal } from './guard.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const seedFile = path.join(here, '..', 'db', 'seed.sql');

async function main() {
  exigirBaseLocal('db:seed (credenciales de demostración)');
  const sql = await readFile(seedFile, 'utf8');
  await pool.query(sql);
  console.log('[seed] datos de ejemplo cargados.');
}

main()
  .catch((err) => {
    console.error('[seed] error:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
