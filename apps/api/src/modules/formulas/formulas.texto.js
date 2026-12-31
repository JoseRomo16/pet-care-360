// Texto de la fórmula: limpieza, caracteres que las fuentes incluidas saben imprimir y formatos de fecha y número.
// Funciones puras y sin dependencias (no cargan el generador de PDF). Las fechas se escriben a mano, sin `Intl`: su salida
// cambia entre versiones de Node y el mismo contenido debe dar siempre los mismos bytes.

// Lo que cubre Inter-Regular.ttf (fuentes/LEEME.md). Una prueba lo compara con la fuente real.
const RANGOS = '\\u0020-\\u007e\\u00a1-\\u00ac\\u00ae-\\u0148\\u014a-\\u017f\\u0192\\u0218-\\u021b\\u02c6\\u02da\\u02dc\\u2010-\\u2015'
  + '\\u2018-\\u201e\\u2020-\\u2022\\u2026\\u2030\\u2032\\u2033\\u2039\\u203a\\u2044\\u2070\\u2074-\\u2079\\u2080-\\u2089\\u20ac\\u2116\\u2122'
  + '\\u2150-\\u215e\\u2190-\\u2193\\u2212\\u2248\\u2260\\u2264\\u2265\\u25a1';
export const IMPRIMIBLE = new RegExp(`^[${RANGOS}]$`, 'u');

/** Marca visible de un carácter que no se puede imprimir: quien lee nota que falta algo. */
export const FALTANTE = '□';

/**
 * Deja el texto listo para guardar: composición Unicode única, espacios corrientes, sin caracteres de control ni marcas
 * invisibles o de dirección (podrían mostrar un texto distinto del guardado). `multilinea` conserva los saltos de línea.
 */
export function limpiarTexto(valor, { multilinea = false } = {}) {
  const t = String(valor).toWellFormed().normalize('NFC')
    .replace(/\r\n?|[\u2028\u2029\u0085]/g, '\n')
    .replace(/\u03bc/g, '\u00b5') // «mu» griega → signo micro: se ven iguales («µg»)
    .replace(/[\t\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .replace(/(?!\n)[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, '');
  if (!multilinea) return t.replace(/\s+/g, ' ').trim();
  return t.replace(/ +/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
}

/** Los caracteres del texto que no se pueden imprimir, sin repetir. */
export function noImprimibles(texto) {
  return [...new Set([...texto].filter((c) => c !== '\n' && !IMPRIMIBLE.test(c)))];
}

/** Cambia cada carácter que no se puede imprimir por «□». */
export const paraImprimir = (texto) => [...texto].map((c) => (c === '\n' || IMPRIMIBLE.test(c) ? c : FALTANTE)).join('');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const partes = (ymd) => ymd.split('-').map(Number);

/** '2027-01-13' → «13 de enero de 2027» */
export function fechaLarga(ymd) {
  const [a, m, d] = partes(ymd);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** '2027-01-13' → «Miércoles 13 de enero de 2027» */
export const fechaConDia = (ymd) => `${DIAS[new Date(`${ymd}T00:00:00Z`).getUTCDay()]} ${fechaLarga(ymd)}`;

/** '2027-01-13' → «13 ene», o «13 ene 2027» con el año. */
export function fechaCorta(ymd, conAnio = false) {
  const [a, m, d] = partes(ymd);
  return `${d} ${MESES[m - 1].slice(0, 3)}${conAnio ? ` ${a}` : ''}`;
}

/** Instante ISO → «30 dic 2026, 4:20 p. m.» en hora de Colombia (UTC−5 todo el año). */
export function fechaHora(instante) {
  const local = new Date(Date.parse(instante) - 5 * 3600000).toISOString();
  const [h, min] = [Number(local.slice(11, 13)), local.slice(14, 16)];
  return `${fechaCorta(local.slice(0, 10), true)}, ${h % 12 || 12}:${min} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** 4.2 → «4,2» (coma decimal). */
export const numero = (n) => String(n).replace('.', ',');
