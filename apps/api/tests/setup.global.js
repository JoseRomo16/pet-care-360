// globalSetup de Vitest: recrea el esquema y carga el seed una vez antes de la suite.
// Usa un cliente pg propio para no interferir con el pool de la aplicación.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { env } from '../src/config/env.js';
import { exigirBaseLocal } from '../scripts/guard.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export default async function setup() {
  exigirBaseLocal('La suite de pruebas (recrea el esquema)');
  const client = new pg.Client({ connectionString: env.databaseUrl });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  // Aplica todas las migraciones en orden, luego el seed.
  const dir = path.join(root, 'db/migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    await client.query(await readFile(path.join(dir, f), 'utf8'));
  }
  await client.query(await readFile(path.join(root, 'db/seed.sql'), 'utf8'));
  await client.end();
}
