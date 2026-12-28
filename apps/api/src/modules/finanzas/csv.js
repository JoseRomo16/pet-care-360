// CSV para Excel en español: UTF-8 con BOM, separador «;». Los textos se neutralizan contra inyección de fórmulas
// (OWASP «CSV injection»): todo texto que empiece por = + - @ tabulación o retorno lleva una comilla simple delante.
const BOM = '\uFEFF';
const PELIGROSOS = /^[=+\-@\t\r]/;

/** Texto de una celda: neutraliza fórmulas y, si hace falta, lo encierra en comillas (separador, comillas o saltos de línea). */
export function celdaTexto(valor) {
  let t = valor === null || valor === undefined ? '' : String(valor);
  if (PELIGROSOS.test(t)) t = `'${t}`;
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Un monto como número sin formato (sin miles ni símbolo). */
export const celdaNumero = (valor) => String(Number(valor));

/** `filas` = arreglo de arreglos ya convertidos con celdaTexto/celdaNumero. */
export function aCsv(encabezados, filas) {
  return BOM + [encabezados.map(celdaTexto).join(';'), ...filas.map((f) => f.join(';'))].join('\r\n') + '\r\n';
}
