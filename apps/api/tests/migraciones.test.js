import { describe, it, expect, afterAll, afterEach, beforeEach } from 'vitest';
import request from 'supertest';
import { mkdtemp, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { app } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import {
  comprobarMigraciones, vigilarMigraciones, migracionesPendientes, reiniciarEstadoMigraciones, RECHEQUEO_MS,
} from '../src/utils/migraciones.js';

// Aviso de migraciones pendientes (QA, tarea C): solo LEE, nunca bloquea y /health sigue respondiendo 200 con la CANTIDAD
// (los nombres van al registro). Las pruebas usan una carpeta temporal y una «consulta» falsa: no tocan la base.
let dir;
let vigilancia;
const aplicadas = (...nombres) => async () => ({ rows: nombres.map((archivo) => ({ archivo })) });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => {
  reiniciarEstadoMigraciones();
  dir = await mkdtemp(path.join(tmpdir(), 'petcare-migraciones-'));
  for (const f of ['001_base.sql', '002_citas.sql', '003_pagos.sql', 'LEEME.txt']) await writeFile(path.join(dir, f), '-- prueba');
});
afterEach(async () => {
  vigilancia?.detener();
  vigilancia = null;
  await rm(dir, { recursive: true, force: true });
  reiniciarEstadoMigraciones();
});
afterAll(async () => { await closePool(); });

describe('comprobarMigraciones', () => {
  it('devuelve, en orden, las migraciones de la carpeta que no están registradas (ignora lo que no es .sql)', async () => {
    const faltan = await comprobarMigraciones({ dir, consultar: aplicadas('001_base.sql', '003_pagos.sql') });
    expect(faltan).toEqual(['002_citas.sql']);
  });

  it('sin pendientes devuelve una lista vacía', async () => {
    expect(await comprobarMigraciones({ dir, consultar: aplicadas('001_base.sql', '002_citas.sql', '003_pagos.sql') })).toEqual([]);
  });

  // El globalSetup de las pruebas aplica los .sql sin registrarlos en schema_migrations (lo hace scripts/migrate.js): la
  // prueba crea y llena la tabla ella misma, y la borra al terminar, para ejercitar el SELECT real contra Postgres.
  it('con la base y la carpeta reales: no hay pendientes si todo está registrado, y detecta una migración sin registrar', async () => {
    const reales = fileURLToPath(new URL('../db/migrations', import.meta.url));
    const archivos = (await readdir(reales)).filter((f) => f.endsWith('.sql')).sort();
    await query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      archivo TEXT PRIMARY KEY, aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now())`);
    try {
      for (const f of archivos) await query('INSERT INTO schema_migrations (archivo) VALUES ($1) ON CONFLICT DO NOTHING', [f]);
      expect(await comprobarMigraciones()).toEqual([]);

      const ultima = archivos.at(-1);
      await query('DELETE FROM schema_migrations WHERE archivo = $1', [ultima]);
      expect(await comprobarMigraciones()).toEqual([ultima]);
    } finally {
      await query('DROP TABLE IF EXISTS schema_migrations');
    }
  });

  it('con la base real SIN la tabla schema_migrations: no lanza hacia fuera, queda «desconocido» y el registro explica por qué', async () => {
    await query('DROP TABLE IF EXISTS schema_migrations');
    const eventos = [];
    vigilancia = vigilarMigraciones({ cada: 60_000, log: (nivel, tipo, datos) => eventos.push({ nivel, tipo, datos }) });
    await expect(vigilancia.primera).resolves.toBeUndefined();
    expect(migracionesPendientes()).toBeNull();
    expect(eventos).toHaveLength(1);
    expect(eventos[0].tipo).toBe('migraciones_sin_comprobar');
    expect(eventos[0].datos.codigo).toBe('42P01');
    expect(eventos[0].datos.motivo).toMatch(/npm run db:migrate/);
  });

  it('solo lee: la única consulta que hace es un SELECT sobre schema_migrations', async () => {
    const sqls = [];
    await comprobarMigraciones({ dir, consultar: async (sql) => { sqls.push(sql); return { rows: [] }; } });
    expect(sqls).toHaveLength(1);
    expect(sqls[0]).toMatch(/^\s*SELECT\s+archivo\s+FROM\s+schema_migrations\s*$/i);
  });
});

describe('vigilarMigraciones y /health', () => {
  it('antes de comprobar nada, /health responde 200 con migraciones_pendientes null', async () => {
    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: 'ok', service: 'petcare360-api', migraciones_pendientes: null });
  });

  it('con pendientes: avisa en el registro con los NOMBRES, y /health responde 200 solo con la CANTIDAD', async () => {
    const eventos = [];
    vigilancia = vigilarMigraciones({
      dir, consultar: aplicadas('001_base.sql'), cada: 60_000, log: (nivel, tipo, datos) => eventos.push({ nivel, tipo, datos }),
    });
    await vigilancia.primera;

    expect(migracionesPendientes()).toBe(2);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].nivel).toBe('warn');
    expect(eventos[0].tipo).toBe('migraciones_pendientes');
    expect(eventos[0].datos.cantidad).toBe(2);
    expect(eventos[0].datos.archivos).toEqual(['002_citas.sql', '003_pagos.sql']);

    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('ok');
    expect(r.body.migraciones_pendientes).toBe(2);
    // Los nombres NO salen por /health.
    expect(JSON.stringify(r.body)).not.toMatch(/citas|pagos|\.sql/);
    expect(Object.keys(r.body).sort()).toEqual(['migraciones_pendientes', 'service', 'status']);
  });

  it('al día: /health muestra 0 y el arranque normal no hace ruido en el registro', async () => {
    const eventos = [];
    vigilancia = vigilarMigraciones({
      dir, consultar: aplicadas('001_base.sql', '002_citas.sql', '003_pagos.sql'), cada: 60_000, log: (...a) => eventos.push(a),
    });
    await vigilancia.primera;
    expect(migracionesPendientes()).toBe(0);
    expect(eventos).toEqual([]);
    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    expect(r.body.migraciones_pendientes).toBe(0);
  });

  it('si el rol no puede leer schema_migrations: no falla, /health sigue en 200 con null y el registro dice qué hacer', async () => {
    const eventos = [];
    const denegado = Object.assign(new Error('permission denied for table schema_migrations'), { code: '42501' });
    vigilancia = vigilarMigraciones({
      dir, consultar: async () => { throw denegado; }, cada: 60_000, log: (nivel, tipo, datos) => eventos.push({ nivel, tipo, datos }),
    });
    await expect(vigilancia.primera).resolves.toBeUndefined();

    expect(migracionesPendientes()).toBeNull();
    expect(eventos).toHaveLength(1);
    expect(eventos[0].nivel).toBe('warn');
    expect(eventos[0].tipo).toBe('migraciones_sin_comprobar');
    expect(eventos[0].datos.codigo).toBe('42501');
    expect(eventos[0].datos.motivo).toMatch(/GRANT SELECT ON schema_migrations TO petcare_app/);

    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    expect(r.body.migraciones_pendientes).toBeNull();
  });

  it('un error cualquiera (base caída, tabla inexistente) tampoco lanza: queda «desconocido»', async () => {
    const eventos = [];
    vigilancia = vigilarMigraciones({
      dir, consultar: async () => { throw new Error('connect ECONNREFUSED 10.0.0.1:5432'); }, cada: 60_000,
      log: (nivel, tipo, datos) => eventos.push({ nivel, tipo, datos }),
    });
    await expect(vigilancia.primera).resolves.toBeUndefined();
    expect(migracionesPendientes()).toBeNull();
    // El registro no copia el mensaje del error (podría llevar direcciones o credenciales): solo código y una pista fija.
    expect(JSON.stringify(eventos)).not.toMatch(/ECONNREFUSED|10\.0\.0\.1/);
  });

  it('una carpeta de migraciones ilegible tampoco lanza', async () => {
    vigilancia = vigilarMigraciones({ dir: path.join(dir, 'no-existe'), consultar: aplicadas(), cada: 60_000, log: () => {} });
    await expect(vigilancia.primera).resolves.toBeUndefined();
    expect(migracionesPendientes()).toBeNull();
  });

  it('mientras haya pendientes vuelve a comprobar; avisa una sola vez por cambio y para cuando queda al día', async () => {
    const eventos = [];
    let llamadas = 0;
    // Vueltas 1 y 2: falta la 003. Vuelta 3 en adelante: al día.
    const consultar = async () => {
      llamadas += 1;
      return { rows: ['001_base.sql', '002_citas.sql', ...(llamadas >= 3 ? ['003_pagos.sql'] : [])].map((archivo) => ({ archivo })) };
    };
    vigilancia = vigilarMigraciones({ dir, consultar, cada: 15, log: (nivel, tipo, datos) => eventos.push({ nivel, tipo, datos }) });
    await vigilancia.primera;
    expect(migracionesPendientes()).toBe(1);

    for (let i = 0; i < 100 && migracionesPendientes() !== 0; i += 1) await dormir(15);
    expect(migracionesPendientes()).toBe(0);

    // El aviso de pendientes salió UNA vez (aunque se comprobó dos veces con el mismo resultado) y luego «al día».
    expect(eventos.map((e) => e.tipo)).toEqual(['migraciones_pendientes', 'migraciones_al_dia']);
    expect(eventos[0].datos.archivos).toEqual(['003_pagos.sql']);

    // Ya al día: no se programan más comprobaciones.
    const alCerrar = llamadas;
    await dormir(120);
    expect(llamadas).toBe(alCerrar);
  });

  it('detener() cancela el reintento programado', async () => {
    let llamadas = 0;
    vigilancia = vigilarMigraciones({
      dir, consultar: async () => { llamadas += 1; return { rows: [] }; }, cada: 10, log: () => {},
    });
    // Aún sin esperar la primera vuelta: se detiene y no debe haber comprobaciones periódicas después de ella.
    vigilancia.detener();
    await vigilancia.primera;
    const tras = llamadas;
    await dormir(80);
    expect(llamadas).toBe(tras);
  });

  it('el reintento por defecto es de 5 minutos', () => {
    expect(RECHEQUEO_MS).toBe(5 * 60 * 1000);
  });
});
