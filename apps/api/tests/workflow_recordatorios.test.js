// El paso del workflow «Recordatorios», ejecutado tal cual con un `curl` de mentira: cuándo falla, cuándo advierte y qué escribe.
import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const yml = readFileSync(path.join(raiz, '.github/workflows/recordatorios.yml'), 'utf8').replace(/\r\n/g, '\n');
const bloque = yml.slice(yml.indexOf('        run: |\n') + '        run: |\n'.length);
const script = bloque.split('\n').map((l) => l.slice(10)).join('\n');

const temporales = [];
afterAll(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })));

function correr(respuesta, codigo = '200') {
  const dir = mkdtempSync(path.join(tmpdir(), 'recordatorios-'));
  temporales.push(dir);
  writeFileSync(path.join(dir, 'fuente.json'), typeof respuesta === 'string' ? respuesta : JSON.stringify(respuesta));
  // `curl` de mentira: copia la respuesta donde pide --output y devuelve el código HTTP.
  const curl = `curl() { while [ $# -gt 0 ]; do if [ "$1" = "--output" ]; then cp "$RUNNER_TEMP/fuente.json" "$2"; fi; shift; done; printf '${codigo}'; }\n`;
  writeFileSync(path.join(dir, 'paso.sh'), curl + script);
  const barras = (p) => p.replace(/\\/g, '/');
  const r = spawnSync('bash', ['-e', barras(path.join(dir, 'paso.sh'))], {
    cwd: raiz, encoding: 'utf8',
    env: { ...process.env, API_URL: 'https://api.invalid/api/v1', CRON_SECRET: 'x'.repeat(32), RUNNER_TEMP: barras(dir) },
  });
  return { codigo: r.status, salida: `${r.stdout}${r.stderr}` };
}

const bien = (cambios = {}) => ({
  ahora: '2030-01-01T12:00:00.000Z',
  cita24h: { enviados: 3, fallidos: 0 }, cita2h: { enviados: 0, fallidos: 0 }, salud: { enviados: 0, fallidos: 0 },
  reservasLiberadas: 0,
  devoluciones: { revisadas: 0, cerradas: 0, vencidas: 0, sin_respuesta: 0, errores: 0 },
  ayuda: { autocierre: 0, depuracion: { activa: false } },
  ...cambios,
});

describe('Workflow de recordatorios', () => {
  it('todo bien: termina en verde y sin advertencias', () => {
    const r = correr(bien());
    expect(r.codigo).toBe(0);
    expect(r.salida).not.toContain('::warning::');
  });

  it.each(['devoluciones', 'ayuda', 'reservasLiberadas'])('«%s» en null: termina en rojo', (campo) => {
    const r = correr(bien({ [campo]: null }));
    expect(r.codigo).not.toBe(0);
    expect(r.salida).toContain('::error::');
  });

  it('fallan todos los correos de la pasada (dos o más): rojo', () => {
    const r = correr(bien({ cita24h: { enviados: 0, fallidos: 2 }, salud: { enviados: 0, fallidos: 1 } }));
    expect(r.codigo).not.toBe(0);
  });

  it.each([
    ['un solo correo fallido y nada más que enviar', { cita24h: { enviados: 0, fallidos: 1 } }],
    ['unos pocos fallidos entre otros enviados', { cita24h: { enviados: 5, fallidos: 2 } }],
    ['devoluciones sin respuesta de Wompi', { devoluciones: { revisadas: 2, cerradas: 0, vencidas: 0, sin_respuesta: 2, errores: 0 } }],
    ['devoluciones que no se pudieron revisar', { devoluciones: { revisadas: 2, cerradas: 1, vencidas: 0, sin_respuesta: 0, errores: 1 } }],
  ])('%s: verde con advertencia', (_, cambios) => {
    const r = correr(bien(cambios));
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('::warning::');
  });

  it('el registro no copia la respuesta: ni correos ni nombres, venga como venga', () => {
    const secreto = { correo: 'persona@ejemplo.com', nombre: 'Persona Ejemplo' };
    for (const r of [
      correr(bien({ extra: secreto, ayuda: { detalle: secreto } })),
      correr({ error: { code: 'ERROR_INTERNO', message: `${secreto.nombre} ${secreto.correo}` } }, '500'),
      correr(`<html>${secreto.correo} ${secreto.nombre}</html>`),
    ]) {
      expect(r.salida).not.toContain(secreto.correo);
      expect(r.salida).not.toContain(secreto.nombre);
    }
  });

  it('HTTP distinto de 200 o respuesta ilegible: rojo', () => {
    expect(correr({ error: { code: 'NO_AUTENTICADO' } }, '401').codigo).not.toBe(0);
    expect(correr('no es json').codigo).not.toBe(0);
  });
});
