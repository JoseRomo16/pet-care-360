// Pruebas del validador: un repositorio mínimo correcto y, sobre él, un error sembrado de cada tipo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const VALIDADOR = join(import.meta.dirname, 'validar-docs.mjs');
const ARTICULO = 'docs/conocimiento/cliente/a.md';

const articulo = ({ cuerpo = 'Ver el [glosario](../glosario.md#cita).', visibilidad = 'publica', errores = '[CITA_SOLAPADA]', revisado = '2026-12-30' } = {}) => `---
id: cliente-a
titulo: ¿Cómo agendo?
audiencia: [cliente]
visibilidad: ${visibilidad}
temas: [agendar]
errores: ${errores}
fuentes:
  - apps/api/src/a.js
revisado: ${revisado}
---

## ¿Cómo agendo?
${cuerpo}
`;

const BASE = {
  [ARTICULO]: articulo(),
  'docs/conocimiento/glosario.md': '# Glosario\n\n## Cita\nUna visita.\n',
  'apps/api/src/a.js': "export const f = () => AppError.negocio('CITA_SOLAPADA', 'Ocupado');\n",
  'apps/api/specs/api-contract.md': '# Contrato\n\n## Códigos de error\n| `CITA_SOLAPADA` | 422 | |\n',
  'apps/api/.env.example': 'JWT_SECRET=\n',
  'apps/api/db/001.sql': 'CREATE TABLE cita (id int);\nCREATE TABLE plan_servicio (id int);\n',
};

function validar(cambios = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'validar-docs-'));
  try {
    for (const [ruta, contenido] of Object.entries({ ...BASE, ...cambios })) {
      mkdirSync(dirname(join(raiz, ruta)), { recursive: true });
      writeFileSync(join(raiz, ruta), contenido);
    }
    const env = { ...process.env, GITHUB_ACTIONS: '' };
    try {
      return { codigo: 0, salida: execFileSync(process.execPath, [VALIDADOR, raiz], { encoding: 'utf8', env }) };
    } catch (e) {
      return { codigo: e.status, salida: e.stdout };
    }
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

/** Falla, y señala ese archivo y esa línea con ese mensaje. */
function falla(cambios, donde, mensaje) {
  const { codigo, salida } = validar(cambios);
  assert.equal(codigo, 1, salida);
  assert.ok(salida.split('\n').some((l) => l.startsWith(`${donde}  `) && l.includes(mensaje)), salida);
}

test('el repositorio mínimo pasa', () => {
  const { codigo, salida } = validar();
  assert.equal(codigo, 0, salida);
});

test('encabezado: falta un campo', () => {
  falla({ [ARTICULO]: articulo().replace('temas: [agendar]\n', '') }, `${ARTICULO}:10`, 'falta el campo «temas»');
});

test('encabezado: sin bloque, orden cambiado, valor inválido e id repetido', () => {
  falla({ [ARTICULO]: '## Sin encabezado\n' }, `${ARTICULO}:1`, 'falta el bloque');
  falla({ [ARTICULO]: articulo().replace('id: cliente-a\ntitulo: ¿Cómo agendo?', 'titulo: ¿Cómo agendo?\nid: cliente-a') }, `${ARTICULO}:2`, 'en este orden');
  falla({ [ARTICULO]: articulo({ visibilidad: 'privada' }) }, `${ARTICULO}:5`, '«visibilidad»');
  falla({ [ARTICULO]: articulo({ revisado: '2026-02-30' }) }, `${ARTICULO}:10`, '«revisado»');
  falla({ 'docs/conocimiento/cliente/b.md': articulo() }, 'docs/conocimiento/cliente/b.md:2', '«id» repetido');
});

test('enlace: archivo que no existe, título que no existe y fuente que no existe', () => {
  falla({ [ARTICULO]: articulo({ cuerpo: '[otro](./no-existe.md)' }) }, `${ARTICULO}:14`, 'enlace roto: ./no-existe.md');
  falla({ [ARTICULO]: articulo({ cuerpo: '[g](../glosario.md#plan)' }) }, `${ARTICULO}:14`, 'no existe el título');
  falla({ [ARTICULO]: articulo().replace('src/a.js', 'src/b.js') }, `${ARTICULO}:8`, 'la fuente');
  falla({ 'README.md': 'Uno\n\n![foto](docs/img/no.webp)\n' }, 'README.md:3', 'enlace roto');
});

test('enlace: lo que va dentro de código o apunta fuera no se revisa', () => {
  const { codigo, salida } = validar({ 'README.md': '`[a](no.md)`\n\n```\n[b](no.md)\n```\n[c](https://example.com/x) [d](/ayuda)\n' });
  assert.equal(codigo, 0, salida);
});

test('código de error: sin documentar en el contrato', () => {
  falla({ 'apps/api/src/b.js': "\nthrow new AppError(\n  'CODIGO_NUEVO', 422, 'x');\n" }, 'apps/api/src/b.js:2', 'CODIGO_NUEVO');
  falla({ 'apps/api/src/b.js': "res.json({ error: { code: 'OTRO_CODIGO' } });\n" }, 'apps/api/src/b.js:1', 'OTRO_CODIGO');
});

test('código de error: vale documentado junto a su ruta, fuera de la tabla', () => {
  const { codigo, salida } = validar({
    'apps/api/specs/api-contract.md': '# Contrato\n\nPOST /citas responde `422 CITA_SOLAPADA`.\n',
  });
  assert.equal(codigo, 0, salida);
});

test('código de error: un artículo cita uno que no existe', () => {
  falla({ [ARTICULO]: articulo({ errores: '[NO_EXISTE]' }) }, `${ARTICULO}:7`, 'NO_EXISTE');
});

test('dato interno en una página pública: ruta, endpoint, variable, clave y tabla', () => {
  for (const [cuerpo, mensaje] of [
    ['Entra a /admin/citas', 'ruta de administración'],
    ['Llama a GET /planes', 'ruta de administración'],
    ['Cambia JWT_SECRET', 'variable de entorno'],
    ['Usa pub_test_abc123', 'clave o secreto'],
    ['Se guarda en plan_servicio', 'nombre de tabla'],
    ['Se guarda en `cita`', 'nombre de tabla'],
    ['Está en la tabla cita', 'nombre de tabla'],
  ]) {
    falla({ [ARTICULO]: articulo({ cuerpo }) }, `${ARTICULO}:14`, mensaje);
  }
});

test('dato interno: una página interna puede tenerlo, y «cita» como palabra no es una tabla', () => {
  const interna = validar({ [ARTICULO]: articulo({ visibilidad: 'interna', cuerpo: 'Entra a /admin y cambia JWT_SECRET' }) });
  assert.equal(interna.codigo, 0, interna.salida);
  const comun = validar({ [ARTICULO]: articulo({ cuerpo: 'Tu cita queda en /ayuda y en /privacidad.' }) });
  assert.equal(comun.codigo, 0, comun.salida);
});
