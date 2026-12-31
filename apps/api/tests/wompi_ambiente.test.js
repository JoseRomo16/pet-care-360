// Las cuatro llaves de Wompi deben ser del mismo ambiente. Se arranca de verdad la configuración en otro proceso.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const api = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRUEBA = { WOMPI_PUBLIC_KEY: 'pub_test_AAA111', WOMPI_PRIVATE_KEY: 'prv_test_BBB222', WOMPI_EVENTS_SECRET: 'test_events_CCC333', WOMPI_INTEGRITY_SECRET: 'test_integrity_DDD444' };
const REAL = { WOMPI_PUBLIC_KEY: 'pub_prod_AAA111', WOMPI_PRIVATE_KEY: 'prv_prod_BBB222', WOMPI_EVENTS_SECRET: 'prod_events_CCC333', WOMPI_INTEGRITY_SECRET: 'prod_integrity_DDD444' };

function arrancar(llaves) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config/env.js')"], {
    cwd: api, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'development', PAGOS_PROVEEDOR: 'wompi', ...llaves },
  });
  return { codigo: r.status, salida: `${r.stdout}\n${r.stderr}` };
}
const sinValores = (salida, llaves) => { for (const v of Object.values(llaves)) expect(salida).not.toContain(v); };

describe('Ambiente de las llaves de Wompi al arrancar', () => {
  it.each([['de prueba', PRUEBA], ['de producción', REAL]])('las cuatro %s: arranca sin advertencias', (_, llaves) => {
    const r = arrancar(llaves);
    expect(r.codigo).toBe(0);
    expect(r.salida).not.toContain('WOMPI_');
  });

  it.each(Object.keys(PRUEBA))('%s de producción entre llaves de prueba: no arranca y nombra variables, no valores', (nombre) => {
    const llaves = { ...PRUEBA, [nombre]: REAL[nombre] };
    const r = arrancar(llaves);
    expect(r.codigo).not.toBe(0);
    expect(r.salida).toContain('mezclan');
    for (const k of Object.keys(llaves)) expect(r.salida).toContain(k);
    sinValores(r.salida, llaves);
  });

  it('un prefijo que no se reconoce solo advierte (nombrando la variable)', () => {
    const llaves = { ...PRUEBA, WOMPI_EVENTS_SECRET: 'otro_formato_EEE555' };
    const r = arrancar(llaves);
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('WOMPI_EVENTS_SECRET');
    sinValores(r.salida, llaves);
  });

  it('el prefijo debe corresponder a su variable: una llave privada puesta como pública no se reconoce', () => {
    const r = arrancar({ ...PRUEBA, WOMPI_PUBLIC_KEY: PRUEBA.WOMPI_PRIVATE_KEY });
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('WOMPI_PUBLIC_KEY');
  });
});
