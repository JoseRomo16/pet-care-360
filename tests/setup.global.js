// globalSetup de Vitest: recrea el esquema y carga el seed una vez antes de la suite.
// Usa un cliente pg propio para no interferir con el pool de la aplicación.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { env } from '../src/config/env.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export default async function setup() {
  const client = new pg.Client({ connectionString: env.databaseUrl });
  await client.connect();
  const migration = await readFile(path.join(root, 'db/migrations/001_init.sql'), 'utf8');
  const seed = await readFile(path.join(root, 'db/seed.sql'), 'utf8');
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  await client.query(migration);
  await client.query(seed);
  await client.end();
}
