// Rol de la API en Supabase (db/security/02_supabase_app_role.sql): se puede volver a ejecutar tras una migración. Lo que la 023
// protege contra borrado debe seguir protegido después.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { env } from '../src/config/env.js';
import { closePool, query } from '../src/config/db.js';

// Mismo SQL con otros nombres de rol (los roles son de todo el servidor y no se deben pisar) y con el dueño de esta base.
const sufijo = `${process.pid}_${Date.now()}`;
const rol = `petcare_app_prueba_${sufijo}`;
const latido = `petcare_keepalive_prueba_${sufijo}`;
const baseVacia = `rol_app_vacia_${sufijo}`;
const guion = readFileSync(new URL('../db/security/02_supabase_app_role.sql', import.meta.url), 'utf8');
const SIN_BORRADO = ['formula', 'formula_item', 'formula_etapa', 'formula_consecutivo', 'examen_solicitado', 'formula_acceso'];
let sql;

const puede = async (tabla, permiso) => (await query('SELECT has_table_privilege($1, $2, $3) AS si', [rol, `public.${tabla}`, permiso])).rows[0].si;

beforeAll(async () => {
  const dueno = (await query('SELECT current_user AS u')).rows[0].u;
  sql = guion.replaceAll('petcare_app', rol).replaceAll('petcare_keepalive', latido).replaceAll('FOR ROLE postgres', `FOR ROLE "${dueno}"`);
});
afterAll(async () => {
  await query(`DROP DATABASE IF EXISTS ${baseVacia} WITH (FORCE)`);
  for (const r of [rol, latido]) {
    if ((await query('SELECT 1 FROM pg_roles WHERE rolname = $1', [r])).rowCount) {
      await query(`DROP OWNED BY ${r}`);
      await query(`DROP ROLE ${r}`);
    }
  }
  await closePool();
});

describe('02_supabase_app_role.sql', () => {
  it('ejecutado después de la 023 (y otra vez) no devuelve DELETE sobre las fórmulas', async () => {
    await query(sql);
    await query(sql);
    for (const tabla of SIN_BORRADO) {
      expect(await puede(tabla, 'DELETE'), tabla).toBe(false);
      for (const permiso of ['SELECT', 'INSERT', 'UPDATE']) expect(await puede(tabla, permiso), `${tabla} ${permiso}`).toBe(true);
    }
    expect(await puede('personal_firma', 'DELETE')).toBe(true);
    expect(await puede('medicamento_mascota', 'DELETE')).toBe(true);
  });

  it('también corre en una base sin esas tablas', async () => {
    await query(`CREATE DATABASE ${baseVacia}`);
    const url = new URL(env.databaseUrl);
    url.pathname = `/${baseVacia}`;
    const cliente = new pg.Client({ connectionString: url.toString() });
    await cliente.connect();
    try { await expect(cliente.query(sql)).resolves.toBeDefined(); } finally { await cliente.end(); }
  });
});
