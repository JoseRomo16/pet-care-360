// CSV para Excel en español: UTF-8 con BOM, separador «;». Defensa contra inyección de fórmulas (OWASP «CSV injection») que no
// depende de cómo el lector parta la celda: Excel usa «;» según la región, pero Google Sheets, LibreOffice u otro programa pueden
// partir por «,», y uno que ignore las comillas parte por cualquier separador; cada trozo que empiece por = + - @ sería una fórmula.
//  1) Los caracteres de control (tabulación, retorno, salto de línea…) se vuelven espacios: no pueden separar celdas ni filas.
//  2) Todo TEXTO va entre comillas (las comas y los «;» del nombre no parten la celda en los lectores que respetan comillas).
//  3) Si el texto empieza por = + - @ —aunque haya antes espacios, comillas o apóstrofos— lleva una comilla simple delante; y se hace
//     lo mismo tras cada «,» o «;» del texto, por si un lector ignora las comillas.
const BOM = '\uFEFF';
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const INICIO_DE_CELDA = /(^|[,;])([\s"']*)([=+\-@])/g;

/** Texto de una celda: sin caracteres de control, con las fórmulas neutralizadas y siempre entre comillas. */
export function celdaTexto(valor) {
  const t = (valor === null || valor === undefined ? '' : String(valor))
    .replace(CONTROL, ' ')
    .replace(INICIO_DE_CELDA, "$1'$2$3");
  return `"${t.replace(/"/g, '""')}"`;
}

/** Un monto como número sin formato (sin miles ni símbolo). */
export const celdaNumero = (valor) => String(Number(valor));

/** `encabezados` son textos nuestros (constantes); `filas` = arreglo de arreglos ya convertidos con celdaTexto/celdaNumero. */
export function aCsv(encabezados, filas) {
  return BOM + [encabezados.join(';'), ...filas.map((f) => f.join(';'))].join('\r\n') + '\r\n';
}
