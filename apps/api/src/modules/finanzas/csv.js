// CSV para Excel en español: UTF-8 con BOM, separador «;». Defensa contra inyección de fórmulas (OWASP «CSV injection») que no
// depende de cómo el lector parta la celda: Excel usa «;» según la región, pero Google Sheets, LibreOffice u otro programa pueden
// partir por «,», por tabulación o por salto de línea, y cada trozo que empiece por = + - @ sería una fórmula.
//  1) Todo TEXTO va entre comillas (así una coma o un salto dentro del nombre no parte la celda en los lectores que respetan comillas).
//  2) Si el texto empieza por = + - @ (incluso tras espacios, tabulación o saltos de línea) lleva una comilla simple delante.
//  3) Además, tras cualquier separador posible (; , tabulación, retorno o salto) se neutraliza igual, por si un lector ignora las comillas.
const BOM = '\uFEFF';
const AL_INICIO = /^[\s]*[=+\-@]|^[\t\r\n]/;
const TRAS_SEPARADOR = /([,;\t\r\n])([ ]*)([=+\-@])/g;

/** Texto de una celda: neutraliza fórmulas y lo entrecomilla siempre. */
export function celdaTexto(valor) {
  let t = valor === null || valor === undefined ? '' : String(valor);
  t = t.replace(TRAS_SEPARADOR, "$1$2'$3");
  if (AL_INICIO.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

/** Un monto como número sin formato (sin miles ni símbolo). */
export const celdaNumero = (valor) => String(Number(valor));

/** `encabezados` son textos nuestros (constantes); `filas` = arreglo de arreglos ya convertidos con celdaTexto/celdaNumero. */
export function aCsv(encabezados, filas) {
  return BOM + [encabezados.join(';'), ...filas.map((f) => f.join(';'))].join('\r\n') + '\r\n';
}
