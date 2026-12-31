// Imagen de la firma: comprueba el contenido REAL (no la extensión ni el tipo declarado) antes de meterla en un documento.
// Sin dependencias: lee la estructura del PNG o del JPEG. Devuelve solo lo necesario para pintarla; los datos ocultos de una foto
// (ubicación, equipo, comentarios) no llegan al PDF.
import { crc32, inflateSync } from 'node:zlib';

export const FIRMA = Object.freeze({ maxBytes: 200 * 1024, maxLado: 2000, maxPixeles: 2_000_000, minAncho: 40, minAlto: 15 });

export class FirmaInvalida extends Error {}
const falla = (mensaje) => { throw new FirmaInvalida(mensaje); };
const DANADA = 'La imagen de la firma está dañada o incompleta. Vuelve a subirla.';

function revisarMedidas(ancho, alto) {
  if (ancho > FIRMA.maxLado || alto > FIRMA.maxLado || ancho * alto > FIRMA.maxPixeles) {
    falla(`La imagen de la firma es demasiado grande: máximo ${FIRMA.maxLado} píxeles por lado y 2 megapíxeles en total.`);
  }
  if (ancho < FIRMA.minAncho || alto < FIRMA.minAlto) falla('La imagen de la firma es demasiado pequeña para imprimirse.');
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CANALES = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }; // por tipo de color
const ESENCIALES = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);

function revisarPng(datos) {
  const trozos = [PNG];
  const idat = [];
  let cab = null;
  let paleta = false;
  let pos = 8;
  for (let tipo = ''; tipo !== 'IEND';) {
    if (pos + 12 > datos.length) falla(DANADA);
    const largo = datos.readUInt32BE(pos);
    const fin = pos + 12 + largo;
    if (fin > datos.length) falla(DANADA);
    tipo = datos.toString('latin1', pos + 4, pos + 8);
    const cuerpo = datos.subarray(pos + 8, pos + 8 + largo);
    if (crc32(datos.subarray(pos + 4, pos + 8 + largo)) !== datos.readUInt32BE(fin - 4)) falla(DANADA);
    if ((cab === null) !== (tipo === 'IHDR')) falla(DANADA);
    if (tipo === 'IHDR') {
      if (largo !== 13) falla(DANADA);
      cab = { ancho: cuerpo.readUInt32BE(0), alto: cuerpo.readUInt32BE(4), bits: cuerpo[8], color: cuerpo[9], entrelazado: cuerpo[12] };
      revisarMedidas(cab.ancho, cab.alto);
      if (!CANALES[cab.color] || cuerpo[10] || cuerpo[11]) falla(DANADA);
      if (cab.bits !== 8 || cab.entrelazado) falla('Ese formato de PNG no se puede imprimir. Guarda la firma como PNG de 8 bits sin entrelazar, o como JPEG.');
    }
    if (tipo === 'PLTE') { paleta = true; if (!largo || largo % 3 || largo > 768) falla(DANADA); }
    if (tipo === 'IDAT') idat.push(cuerpo);
    if (ESENCIALES.has(tipo)) trozos.push(datos.subarray(pos, fin));
    pos = fin;
  }
  if (!idat.length || (cab.color === 3 && !paleta)) falla(DANADA);
  // El tamaño descomprimido se conoce de antemano: un archivo pequeño no puede ocupar cientos de MB.
  const fila = cab.ancho * CANALES[cab.color] + 1;
  let pixeles;
  try { pixeles = inflateSync(Buffer.concat(idat), { maxOutputLength: fila * cab.alto + 1 }); } catch { falla(DANADA); }
  if (pixeles.length !== fila * cab.alto) falla(DANADA);
  for (let i = 0; i < pixeles.length; i += fila) if (pixeles[i] > 4) falla(DANADA);
  return { tipo: 'image/png', ancho: cab.ancho, alto: cab.alto, orientacion: 1, datos: Buffer.concat(trozos) };
}

/** Orientación (1 a 8) guardada en el EXIF de una foto; 1 si no hay o no se entiende. */
function orientacionExif(s) {
  if (s.length < 14 || s.toString('latin1', 0, 6) !== 'Exif\0\0') return 1;
  const t = s.subarray(6);
  const le = t.toString('latin1', 0, 2) === 'II';
  const u16 = (p) => (p + 2 <= t.length ? (le ? t.readUInt16LE(p) : t.readUInt16BE(p)) : 0);
  const ifd = le ? t.readUInt32LE(4) : t.readUInt32BE(4);
  for (let i = 0; i < Math.min(u16(ifd), 100); i += 1) {
    const e = ifd + 2 + i * 12;
    if (u16(e) === 0x0112) { const o = u16(e + 8); return o >= 1 && o <= 8 ? o : 1; }
  }
  return 1;
}

function revisarJpeg(datos) {
  const trozos = [datos.subarray(0, 2)];
  let cab = null;
  let orientacion = 1;
  let barridos = 0;
  let pos = 2;
  for (;;) {
    if (pos + 2 > datos.length || datos[pos] !== 0xff) falla(DANADA);
    const m = datos[pos + 1];
    if (m === 0xff) { pos += 1; continue; } // relleno permitido
    if (m === 0xd9) break; // fin de la imagen: lo que venga después se descarta
    if (pos + 4 > datos.length) falla(DANADA);
    let fin = pos + 2 + datos.readUInt16BE(pos + 2);
    if (fin < pos + 4 || fin > datos.length) falla(DANADA);
    const cuerpo = datos.subarray(pos + 4, fin);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
      if (cab || cuerpo.length < 6) falla(DANADA);
      cab = { ancho: cuerpo.readUInt16BE(3), alto: cuerpo.readUInt16BE(1) };
      revisarMedidas(cab.ancho, cab.alto);
      if (m > 0xc2 || cuerpo[0] !== 8 || ![1, 3].includes(cuerpo[5])) falla('Ese formato de JPEG no se puede imprimir. Guarda la firma como PNG o JPEG común.');
    }
    if (m === 0xe1) orientacion = Math.max(orientacion, orientacionExif(cuerpo));
    if (m === 0xda) { // barrido: los datos siguen hasta el próximo marcador real
      if (!cab) falla(DANADA);
      barridos += 1;
      while (fin + 1 < datos.length && !(datos[fin] === 0xff && datos[fin + 1] !== 0 && datos[fin + 1] !== 0xff && !(datos[fin + 1] >= 0xd0 && datos[fin + 1] <= 0xd7))) fin += 1;
    }
    // Fuera comentarios (FE) y datos de aplicación (E0-EF), salvo Adobe (EE), que dice cómo leer los colores.
    if (m !== 0xfe && !(m >= 0xe0 && m <= 0xef && m !== 0xee)) trozos.push(datos.subarray(pos, fin));
    pos = fin;
  }
  if (!cab || !barridos) falla(DANADA);
  return { tipo: 'image/jpeg', ...cab, orientacion, datos: Buffer.concat([...trozos, Buffer.from([0xff, 0xd9])]) };
}

/**
 * Revisa los bytes de una firma. Devuelve `{ tipo, ancho, alto, orientacion, datos }` con la imagen ya sin datos ocultos, o lanza
 * `FirmaInvalida` con un mensaje para quien la subió. Del JPEG se revisa la estructura, no cada píxel.
 */
export function revisarFirma(bytes) {
  const datos = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!datos.length) falla('La imagen de la firma está vacía.');
  if (datos.length > FIRMA.maxBytes) falla(`La imagen de la firma pesa demasiado: máximo ${FIRMA.maxBytes / 1024} KB.`);
  if (datos.subarray(0, 8).equals(PNG)) return revisarPng(datos);
  if (datos[0] === 0xff && datos[1] === 0xd8) return revisarJpeg(datos);
  return falla('La firma debe ser una imagen PNG o JPEG.');
}
