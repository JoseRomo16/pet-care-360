// Validador de la documentación (etapa D5 de docs/PLAN_DOCUMENTACION.md). Solo Node, sin dependencias.
// Uso: node .github/scripts/validar-docs.mjs [raíz del repositorio]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const raiz = resolve(process.argv[2] ?? join(import.meta.dirname, '..', '..'));
const fallos = [];
const fallo = (archivo, linea, mensaje) => fallos.push({ archivo, linea, mensaje });

const OMITIR = new Set(['node_modules', '.git', '.claude', '.impeccable', 'dist', 'coverage', 'test-results', 'playwright-report']);
function archivos(carpeta, patron) {
  const base = join(raiz, carpeta);
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true }).flatMap((e) => {
    const ruta = carpeta ? `${carpeta}/${e.name}` : e.name;
    if (e.isDirectory()) return OMITIR.has(e.name) ? [] : archivos(ruta, patron);
    return patron.test(e.name) ? [ruta] : [];
  }).sort();
}
const leer = (ruta) => readFileSync(join(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const lineaDe = (texto, indice) => texto.slice(0, indice).split('\n').length;

// Los bloques de código no son enlaces ni títulos: se vacían sin cambiar la numeración de líneas.
function sinBloques(lineas) {
  let cerca = null;
  return lineas.map((l) => {
    const m = l.match(/^\s*(```|~~~)/);
    if (cerca) { if (m && m[1] === cerca) cerca = null; return ''; }
    if (m) { cerca = m[1]; return ''; }
    return l;
  });
}

// ---------- 1. Códigos de error del código fuente frente al contrato ----------
const CONTRATO = 'apps/api/specs/api-contract.md';
const contrato = existsSync(join(raiz, CONTRATO)) ? leer(CONTRATO) : '';
// Vale en cualquier parte del contrato: la tabla general o junto a la ruta que lo devuelve.
// Con guion bajo se reconocen en cualquier forma; los de una sola palabra (CONFLICTO), solo en formato de código.
const documentados = new Set(
  [...contrato.matchAll(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|`([A-Z]{4,})`/g)].map((m) => m[1] ?? m[0]),
);
const DECLARACION = /(?:new AppError\(|AppError\.negocio\(|\bcode:)\s*['"`]([A-Z][A-Z0-9_]{3,})['"`]/g;
for (const ruta of archivos('apps/api/src', /\.js$/)) {
  const texto = leer(ruta);
  for (const m of texto.matchAll(DECLARACION)) {
    if (!documentados.has(m[1])) fallo(ruta, lineaDe(texto, m.index), `código de error sin documentar en el contrato: ${m[1]}`);
  }
}

// ---------- 2. Encabezado de los artículos ----------
const CAMPOS = ['id', 'titulo', 'audiencia', 'visibilidad', 'temas', 'errores', 'fuentes', 'revisado'];
const AUDIENCIAS = ['cliente', 'profesional', 'administrador', 'soporte', 'tecnico'];
// Los índices (README.md) y el glosario no son artículos.
const articulos = archivos('docs/conocimiento', /\.md$/).filter((r) => !/(^|\/)(README|glosario)\.md$/.test(r));
const ids = new Map();
const publicos = [];

function encabezado(ruta, lineas) {
  if (lineas[0] !== '---') { fallo(ruta, 1, 'encabezado: falta el bloque entre «---»'); return null; }
  const fin = lineas.indexOf('---', 1);
  if (fin < 0) { fallo(ruta, 1, 'encabezado: falta el «---» de cierre'); return null; }
  const campos = new Map();
  let actual = null;
  for (let i = 1; i < fin; i++) {
    const clave = lineas[i].match(/^([a-z_]+):\s*(.*)$/);
    const item = lineas[i].match(/^\s+-\s+(.*)$/);
    if (clave) {
      const [, nombre, valor] = clave;
      if (!CAMPOS.includes(nombre)) fallo(ruta, i + 1, `encabezado: campo desconocido «${nombre}»`);
      if (campos.has(nombre)) fallo(ruta, i + 1, `encabezado: campo repetido «${nombre}»`);
      const lista = valor.match(/^\[(.*)\]$/);
      actual = {
        linea: i + 1,
        valor: lista ? lista[1].split(',').map((v) => v.trim()).filter(Boolean) : valor.trim(),
      };
      campos.set(nombre, actual);
    } else if (item && actual && (actual.valor === '' || Array.isArray(actual.valor))) {
      actual.valor = [...(actual.valor || []), item[1].trim()];
    }
  }
  return { campos, fin };
}

for (const ruta of articulos) {
  const lineas = leer(ruta).split('\n');
  const e = encabezado(ruta, lineas);
  if (!e) continue;
  const { campos, fin } = e;
  const faltan = CAMPOS.filter((c) => !campos.has(c));
  for (const c of faltan) fallo(ruta, fin + 1, `encabezado: falta el campo «${c}»`);
  const orden = [...campos.keys()].filter((c) => CAMPOS.includes(c));
  if (!faltan.length && orden.join() !== CAMPOS.join()) fallo(ruta, 2, `encabezado: los campos van en este orden: ${CAMPOS.join(', ')}`);

  const revisar = (nombre, ok, mensaje) => {
    const c = campos.get(nombre);
    if (c && !ok(c.valor)) fallo(ruta, c.linea, `encabezado: ${mensaje}`);
  };
  const texto = (v) => typeof v === 'string' && v !== '';
  revisar('id', (v) => texto(v) && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(v), '«id» va en minúsculas con guiones');
  revisar('titulo', texto, '«titulo» está vacío');
  revisar('audiencia', (v) => Array.isArray(v) && v.length > 0 && v.every((a) => AUDIENCIAS.includes(a)), `«audiencia» es una lista con: ${AUDIENCIAS.join(', ')}`);
  revisar('visibilidad', (v) => v === 'publica' || v === 'interna', '«visibilidad» es «publica» o «interna»');
  revisar('temas', (v) => Array.isArray(v) && v.length > 0, '«temas» es una lista con al menos un tema');
  revisar('errores', Array.isArray, '«errores» es una lista ([] si no hay)');
  revisar('fuentes', (v) => Array.isArray(v) && v.length > 0, '«fuentes» es una lista con al menos un archivo');
  revisar('revisado', (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v), '«revisado» es una fecha AAAA-MM-DD');

  const id = campos.get('id');
  if (id && texto(id.valor)) {
    if (ids.has(id.valor)) fallo(ruta, id.linea, `encabezado: «id» repetido (ya está en ${ids.get(id.valor)})`);
    else ids.set(id.valor, ruta);
  }
  const errores = campos.get('errores');
  for (const codigo of Array.isArray(errores?.valor) ? errores.valor : []) {
    if (!documentados.has(codigo)) fallo(ruta, errores.linea, `código de error que no existe en el contrato: ${codigo}`);
  }
  const fuentes = campos.get('fuentes');
  for (const f of Array.isArray(fuentes?.valor) ? fuentes.valor : []) {
    if (!existsSync(join(raiz, f))) fallo(ruta, fuentes.linea, `enlace roto: la fuente «${f}» no existe`);
  }
  if (campos.get('visibilidad')?.valor === 'publica') publicos.push({ ruta, lineas, fin, campos });
}

// ---------- 3. Enlaces internos de todos los .md ----------
// Ancla como la genera GitHub: minúsculas, sin puntuación, espacios → guiones y sufijo -1, -2… si se repite.
const anclasPorArchivo = new Map();
function anclas(ruta) {
  if (!anclasPorArchivo.has(ruta)) {
    const vistas = new Map();
    const set = new Set();
    for (const l of sinBloques(leer(ruta).split('\n'))) {
      const titulo = l.match(/^#{1,6}\s+(.*?)\s*#*$/);
      if (titulo) {
        const base = titulo[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').toLowerCase()
          .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
        const n = vistas.get(base) ?? 0;
        vistas.set(base, n + 1);
        set.add(n ? `${base}-${n}` : base);
      }
      for (const m of l.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) set.add(m[1]);
    }
    anclasPorArchivo.set(ruta, set);
  }
  return anclasPorArchivo.get(ruta);
}

const ENLACE = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|(?:src|href)="([^"]+)"|^\s*\[[^\]]+\]:\s+(\S+)/g;
for (const ruta of archivos('', /\.md$/)) {
  sinBloques(leer(ruta).split('\n')).forEach((linea, i) => {
    for (const m of linea.replace(/`[^`]*`/g, '``').matchAll(ENLACE)) {
      const destino = m[1] ?? m[2] ?? m[3];
      if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(destino)) continue; // externo, o ruta de la app (/ayuda)
      const [camino, ancla] = destino.split('#').map((p) => decodeURIComponent(p));
      const objetivo = camino ? relative(raiz, resolve(raiz, dirname(ruta), camino)).replace(/\\/g, '/') : ruta;
      if (!existsSync(join(raiz, objetivo))) fallo(ruta, i + 1, `enlace roto: ${destino}`);
      else if (ancla && objetivo.endsWith('.md') && !anclas(objetivo).has(ancla)) fallo(ruta, i + 1, `enlace roto, no existe el título: ${destino}`);
    }
  });
}

// ---------- 4. Datos internos en artículos públicos ----------
const variables = new Set();
for (const ejemplo of ['apps/api/.env.example', 'apps/web/.env.example']) {
  if (existsSync(join(raiz, ejemplo))) for (const m of leer(ejemplo).matchAll(/^#?\s*([A-Z][A-Z0-9]*_[A-Z0-9_]+)=/gm)) variables.add(m[1]);
}
const tablas = new Set();
for (const sql of archivos('apps/api/db', /\.sql$/)) {
  for (const m of leer(sql).matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(?:public\.)?([a-z_]+)/gi)) tablas.add(m[1].toLowerCase());
}
const PATRONES = [
  ['ruta de administración o de la API', /(?<![\w/])\/(?:admin|internal|api\/v\d)\b[\w/:-]*|\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/\S*/g],
  ['clave o secreto', /\b(?:pub|prv)_(?:test|prod)_\w*|\b(?:test|prod)_(?:events|integrity)_\w*|\bx(?:keysib|smtpsib)-\w+|\bsk[-_](?:live|test)?[-_]?\w{8,}|\beyJ[\w-]{10,}\.[\w-]+|\bpostgres(?:ql)?:\/\/\S+/g],
];
for (const { ruta, lineas, fin, campos } of publicos) {
  // Se revisa lo que se muestra: título, temas y cuerpo. `fuentes` y `errores` son metadatos.
  const visibles = lineas.map((l, i) => (i > fin ? l : ''));
  for (const nombre of ['titulo', 'temas']) {
    const c = campos.get(nombre);
    if (c) visibles[c.linea - 1] = lineas[c.linea - 1];
  }
  visibles.forEach((linea, i) => {
    const ver = (tipo, dato) => fallo(ruta, i + 1, `dato interno en una página pública (${tipo}): ${dato}`);
    for (const [tipo, patron] of PATRONES) for (const m of linea.matchAll(patron)) ver(tipo, tipo === 'clave o secreto' ? `${m[0].slice(0, 6)}…` : m[0]);
    for (const v of variables) if (new RegExp(`\\b${v}\\b`).test(linea)) ver('variable de entorno', v);
    const enCodigo = [...linea.matchAll(/`([^`]+)`/g)].map((m) => m[1]).join(' ');
    for (const t of tablas) {
      // «cita» o «plan» son palabras corrientes: solo cuentan como tabla en formato de código o tras «tabla».
      const patron = new RegExp(`(?<![\\w-])${t}(?![\\w-])`);
      const esTabla = t.includes('_') ? patron.test(linea) : patron.test(enCodigo) || new RegExp(`\\btabla\\s+${t}\\b`, 'i').test(linea);
      if (esTabla) ver('nombre de tabla', t);
    }
  });
}

if (fallos.length) {
  for (const f of fallos) {
    // En GitHub Actions cada fallo queda anotado sobre su línea.
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f.archivo},line=${f.linea}::${f.mensaje}`);
    console.log(`${f.archivo}:${f.linea}  ${f.mensaje}`);
  }
  console.log(`\n${fallos.length} fallo(s) en la documentación.`);
  process.exitCode = 1;
} else {
  console.log(`Documentación en orden: ${articulos.length} artículos (${publicos.length} públicos), códigos de error documentados.`);
}
