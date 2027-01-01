// Fórmula en PDF (spec features/14-formula-medica.md). Se revisa el PDF REAL con otro lector (pdf.js, vía unpdf), no lo que el
// generador cree haber pintado. Todo el contenido es ficticio.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import { generarFormulaPdf, huellaPdf, validarContenidoFormula } from '../src/modules/formulas/formulas.pdf.js';
import { calcularEtapas, diaEnColombia, textoDuracion } from '../src/modules/formulas/formulas.etapas.js';
import { FIRMA, revisarFirma } from '../src/modules/formulas/formulas.firma.js';
import { IMPRIMIBLE, fechaHora, limpiarTexto } from '../src/modules/formulas/formulas.texto.js';
import { contenidoDeEjemplo, firmaDePrueba, pngDePrueba } from '../scripts/formula-ejemplos.js';

// 80 × 40 px, una raya negra. Creado con ImageMagick, sin metadatos.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAoAFADASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAAMEAQUG/8QALBAAAQQBAgMHBAMAAAAAAAAAAQACAwQRBSEScYETFDEyU2GRQlGCoSJBQ//EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwD7NERAREQEREBFktalWqv7J7y+YjIhjBe8/iN+vgo8WpXPK1lCL7uxJKenlb+0GyxZgqRGWzKyJg+p7sBTqXG3A50cMzIxjhfIzhD+QO/yAp1tLrV5BMQ6ex60zuN/Qnw5DC2oCIpWLMFSIy2ZWRMH1PdgIKrhIAyTgBed3+1a20+oQw/72QWN6N8x/XNdGktnIdqM77h8eB38Yh+A2PXKA7Vo5HFlCJ92QbExeQH3edvjJ9k7pdtnN212Mfo1SR8vO56YXoNa1jQ1jQ1oGAAMALqCFWnXpxllaFkTTueEbk/cn+zzV0RAREQRtRzyxBtefsHE7v4A449s7A+5zyUK2l1q8gmIdPY9aZ3G/oT4chhEQbUREBERAREQEREH/9k=', 'base64');

const dias = (n) => ({ duracion: { tipo: 'dias', dias: n } });
const CONTROL = { duracion: { tipo: 'hasta_control' } };
const INDEFINIDA = { duracion: { tipo: 'indefinida' } };

/** Páginas del PDF: texto, tramos con su posición y número de imágenes. */
async function leer(pdf) {
  const { OPS } = await getResolvedPDFJS();
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const p = await doc.getPage(i);
    const { items } = await p.getTextContent();
    const { fnArray } = await p.getOperatorList();
    paginas.push({
      texto: items.map((t) => t.str + (t.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' '),
      tramos: items.filter((t) => t.str.trim()).map((t) => ({ t: t.str, x: t.transform[4], y: t.transform[5], fin: t.transform[4] + t.width, girado: t.transform[1] !== 0 })),
      imagenes: fnArray.filter((f) => f === OPS.paintImageXObject).length,
      estructura: await p.getStructTree(),
      medidas: p.view,
    });
  }
  return { paginas, texto: paginas.map((p) => p.texto).join(' '), meta: await doc.getMetadata() };
}
const generar = async (contenido, opciones) => leer(await generarFormulaPdf(contenido, opciones));

/** Reglas que debe cumplir CUALQUIER fórmula. */
function revisarReglas({ paginas }, f) {
  paginas.forEach((p, i) => {
    expect(p.texto).toContain(`Página ${i + 1} de ${paginas.length}`);
    expect(p.texto.split(f.consecutivo).length - 1).toBeGreaterThanOrEqual(2); // encabezado y pie
    for (const t of p.tramos.filter((x) => !x.girado)) {
      expect(t.x, t.t).toBeGreaterThanOrEqual(45);
      expect(t.fin, t.t).toBeLessThanOrEqual(612 - 45);
      expect(t.y, t.t).toBeGreaterThan(18);
      expect(t.y > 44 || /^(Fórmula F-|Página)/.test(t.t), `«${t.t}» invade el pie`).toBe(true);
    }
  });
  const conTarjeta = paginas.filter((p) => p.texto.includes('Tarjeta profesional'));
  expect(conTarjeta).toHaveLength(1);
  expect(conTarjeta[0].texto).toContain(f.profesional.nombre);
  expect(conTarjeta[0].texto).toContain('recetario oficial');
  expect(paginas.reduce((n, p) => n + p.imagenes, 0)).toBe(f.profesional.firma ? 1 : 0);
  if (f.profesional.firma) expect(conTarjeta[0].imagenes).toBe(1);
}

describe('fechas de las etapas', () => {
  it('encadena las etapas y cruza el fin de año', () => {
    expect(calcularEtapas('2026-12-30', [dias(2), dias(4), CONTROL], '2027-01-13')).toEqual([
      { tipo: 'dias', dias: 2, inicio: '2026-12-30', fin: '2026-12-31' },
      { tipo: 'dias', dias: 4, inicio: '2027-01-01', fin: '2027-01-04' },
      { tipo: 'hasta_control', dias: null, inicio: '2027-01-05', fin: '2027-01-13' },
    ]);
  });

  it.each([
    ['2027-02-26', 5, '2027-03-02'], ['2028-02-26', 5, '2028-03-01'], // 2028 es bisiesto
    ['2027-04-30', 1, '2027-04-30'], ['2027-01-01', 365, '2027-12-31'],
  ])('desde %s, %i días terminan el %s', (inicio, n, fin) => {
    expect(calcularEtapas(inicio, [dias(n)])[0].fin).toBe(fin);
  });

  it('el día es el de Colombia, no el de UTC', () => {
    expect(diaEnColombia('2027-01-01T01:30:00Z')).toBe('2026-12-31'); // 8:30 p. m. del 31 en Pasto
    expect(diaEnColombia('2027-01-01T05:00:00Z')).toBe('2027-01-01');
    expect(fechaHora('2027-01-01T01:30:00Z')).toBe('31 dic 2026, 8:30 p. m.');
    expect(fechaHora('2027-01-01T05:05:00Z')).toBe('1 ene 2027, 12:05 a. m.');
  });

  it('no depende de la zona horaria del servidor', () => {
    const codigo = `import { calcularEtapas } from ${JSON.stringify(new URL('../src/modules/formulas/formulas.etapas.js', import.meta.url).href)};
      console.log(calcularEtapas('2026-12-30', [{ duracion: { tipo: 'dias', dias: 3 } }])[0].fin);`;
    for (const TZ of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/Bogota']) {
      expect(execFileSync(process.execPath, ['--input-type=module', '-e', codigo], { env: { ...process.env, TZ } }).toString().trim()).toBe('2027-01-01');
    }
  });

  it.each([
    ['después de una indefinida', '2026-12-30', [INDEFINIDA, dias(2)], null],
    ['después de «hasta el control»', '2026-12-30', [CONTROL, dias(2)], '2027-01-13'],
    ['hasta un control sin fecha', '2026-12-30', [CONTROL], null],
    ['cuando el control ya pasó', '2026-12-30', [dias(20), CONTROL], '2027-01-13'],
    ['con cero días', '2026-12-30', [dias(0)], null],
    ['con días partidos', '2026-12-30', [dias(1.5)], null],
    ['con demasiados días', '2026-12-30', [dias(731)], null],
    ['con una fecha que no existe', '2027-02-30', [dias(1)], null],
    ['sin etapas', '2026-12-30', [], null],
    ['sin duración', '2026-12-30', [{}], null],
  ])('rechaza una etapa %s', (_caso, inicio, etapas, control) => {
    expect(() => calcularEtapas(inicio, etapas, control)).toThrow(expect.objectContaining({ code: 'VALIDATION_ERROR', status: 400 }));
  });

  it('escribe la duración sin fechas ambiguas', () => {
    const t = (inicio, etapa, control) => textoDuracion(calcularEtapas(inicio, [etapa], control)[0], '2026-12-30');
    expect(t('2026-12-30', dias(1))).toBe('1 día (30 dic)');
    expect(t('2026-12-30', dias(2))).toBe('2 días (30 y 31 dic)');
    expect(t('2026-12-31', dias(2))).toBe('2 días (31 dic y 1 ene)');
    expect(t('2027-01-01', dias(4))).toBe('4 días (1 al 4 ene)');
    expect(t('2026-12-30', dias(6))).toBe('6 días (30 dic al 4 ene)');
    expect(t('2026-12-30', dias(360))).toBe('360 días (30 dic 2026 al 24 dic 2027)');
    expect(t('2027-01-05', INDEFINIDA)).toBe('Tiempo indefinido, desde el 5 ene');
    expect(t('2027-01-05', CONTROL, '2027-01-13')).toBe('Hasta el control del 13 ene');
  });
});

describe('contenido de la fórmula', () => {
  const campos = (contenido) => {
    try { validarContenidoFormula(contenido); return []; } catch (err) {
      expect(err).toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
      return err.details.map((d) => d.campo);
    }
  };
  const con = (cambiar) => { const f = contenidoDeEjemplo(2); cambiar(f); return campos(f); };

  it('acepta el ejemplo, y lo que devuelve se puede guardar como JSON y volver a validar igual', () => {
    const f = validarContenidoFormula(contenidoDeEjemplo(3));
    expect(validarContenidoFormula(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });

  it.each([
    ['un campo que no existe', (f) => { f.otro = 1; }, ''],
    ['un campo de más en un medicamento', (f) => { f.medicamentos[0].precio = 1; }, 'medicamentos.0'],
    ['sin medicamentos', (f) => { f.medicamentos = []; }, 'medicamentos'],
    ['21 medicamentos', (f) => { f.medicamentos = contenidoDeEjemplo(21).medicamentos; }, 'medicamentos'],
    ['7 etapas', (f) => { f.medicamentos[1].etapas = Array(7).fill(f.medicamentos[1].etapas[0]); }, 'medicamentos.1.etapas'],
    ['cantidad sin unidad', (f) => { f.medicamentos[0].cantidad.unidad = ''; }, 'medicamentos.0.cantidad.unidad'],
    ['unidad que es solo un número', (f) => { f.medicamentos[0].cantidad.unidad = '20'; }, 'medicamentos.0.cantidad.unidad'],
    ['sin peso ni motivo', (f) => { f.mascota.peso = {}; }, 'mascota.peso'],
    ['peso y motivo a la vez', (f) => { f.mascota.peso = { kg: 4, motivo_sin_peso: 'x' }; }, 'mascota.peso'],
    ['alergias sin revisar', (f) => { f.alergias.revisadas = false; }, 'alergias.revisadas'],
    ['sin tarjeta profesional', (f) => { f.profesional.tarjeta = ' '; }, 'profesional.tarjeta'],
    ['consecutivo con otra forma', (f) => { f.consecutivo = '124'; }, 'consecutivo'],
    ['tratamiento anterior a la atención', (f) => { f.medicamentos[0].inicio = '2026-12-29'; }, 'medicamentos.0.inicio'],
    ['una etapa tras otra indefinida', (f) => { f.medicamentos[0].etapas[0].duracion = { tipo: 'indefinida' }; }, 'medicamentos.0.etapas.1.duracion'],
    ['«hasta el control» sin control', (f) => { f.proximo_control = null; }, 'medicamentos.0.etapas.2.duracion'],
    ['anulada antes de emitirse', (f) => { f.anulacion = { anulada_en: '2026-12-29T10:00:00-05:00', motivo: 'x' }; }, 'anulacion.anulada_en'],
    ['anulada sin motivo', (f) => { f.anulacion = { anulada_en: '2027-01-02T10:00:00-05:00', motivo: ' ' }; }, 'anulacion.motivo'],
    ['nombre demasiado largo', (f) => { f.medicamentos[0].nombre = 'a'.repeat(121); }, 'medicamentos.0.nombre'],
    ['texto descomunal', (f) => { f.recomendaciones = 'a '.repeat(500000); }, 'recomendaciones'],
    ['dosis con un carácter que no se imprime', (f) => { f.medicamentos[0].etapas[0].dosis = '2 💊'; }, 'medicamentos.0.etapas.0.dosis'],
  ])('rechaza: %s', (_caso, cambiar, campo) => expect(con(cambiar)).toContain(campo));

  it('limpia caracteres de control, invisibles y de dirección sin perder el texto', () => {
    expect(limpiarTexto('  Lu\u0000na\u202e\u200b\t de\u00a0 prueba\r\n')).toBe('Luna de prueba');
    expect(limpiarTexto('uno\r\n\n\n dos\u2028tres', { multilinea: true })).toBe('uno\ndos\ntres');
    expect(limpiarTexto('5 \u03bcg n\u0303 \ud800')).toBe('5 \u00b5g ñ \ufffd');
  });

  it('la lista de caracteres imprimibles coincide con las fuentes incluidas', async () => {
    const { create } = await import('fontkit');
    for (const n of ['Inter-Regular', 'Inter-SemiBold']) {
      const fuente = create(readFileSync(new URL(`../src/modules/formulas/fuentes/${n}.ttf`, import.meta.url)));
      const sobra = [];
      for (let c = 0x20; c < 0x10000; c += 1) {
        if (c >= 0xd800 && c < 0xe000) continue;
        if (IMPRIMIBLE.test(String.fromCodePoint(c)) && !fuente.hasGlyphForCodePoint(c)) sobra.push(c.toString(16));
      }
      expect(sobra).toEqual([]);
      for (const c of 'áéíóúüñÁÉÍÓÚÜÑ¿¡«»½¼¾⅓⅔⅛µ°±×≤≥–—…%') expect(IMPRIMIBLE.test(c) && fuente.hasGlyphForCodePoint(c.codePointAt(0)), c).toBe(true);
    }
  });
});

describe('imagen de la firma', () => {
  const PNG_OK = pngDePrueba(80, 40, () => 255);
  const trozo = (tipo, datos) => {
    const c = Buffer.concat([Buffer.from(tipo, 'latin1'), datos]);
    const [l, s] = [Buffer.alloc(4), Buffer.alloc(4)];
    l.writeUInt32BE(datos.length); s.writeUInt32BE(crc32(c));
    return Buffer.concat([l, c, s]);
  };
  const png = (ancho, alto, { bits = 8, color = 6, entrelazado = 0, idat = deflateSync(Buffer.alloc(10)) } = {}) => {
    const c = Buffer.alloc(13);
    c.writeUInt32BE(ancho, 0); c.writeUInt32BE(alto, 4); c.set([bits, color, 0, 0, entrelazado], 8);
    return Buffer.concat([PNG_OK.subarray(0, 8), trozo('IHDR', c), trozo('IDAT', idat), trozo('IEND', Buffer.alloc(0))]);
  };

  it('acepta PNG y JPEG reales', () => {
    expect(revisarFirma(PNG_OK)).toMatchObject({ tipo: 'image/png', ancho: 80, alto: 40 });
    expect(revisarFirma(JPEG)).toMatchObject({ tipo: 'image/jpeg', ancho: 80, alto: 40, orientacion: 1 });
  });

  it.each([
    ['vacía', Buffer.alloc(0), /vacía/],
    ['un PDF', Buffer.from('%PDF-1.7 …'), /PNG o JPEG/],
    ['un SVG', Buffer.from('<svg onload="x"/>'), /PNG o JPEG/],
    ['solo la cabecera de PNG', PNG_OK.subarray(0, 8), /dañada/],
    ['PNG cortado', PNG_OK.subarray(0, PNG_OK.length - 20), /dañada/],
    ['PNG con un byte cambiado', Buffer.concat([PNG_OK.subarray(0, 45), Buffer.from([PNG_OK[45] ^ 1]), PNG_OK.subarray(46)]), /dañada/],
    ['PNG con menos píxeles de los que dice', png(100, 100), /dañada/],
    ['PNG que se infla más de lo que dice', png(100, 100, { idat: deflateSync(Buffer.alloc(50_000_000)) }), /dañada/],
    ['PNG de 60.000 píxeles por lado', png(60000, 60000), /demasiado grande/],
    ['PNG diminuto', png(5, 5), /demasiado pequeña/],
    ['PNG de 16 bits', png(100, 100, { bits: 16 }), /8 bits/],
    ['PNG entrelazado', png(100, 100, { entrelazado: 1 }), /8 bits/],
    ['JPEG de solo cabecera', JPEG.subarray(0, 4), /dañada/],
    ['JPEG cortado', JPEG.subarray(0, JPEG.length - 30), /dañada/],
    ['más de 200 KB', Buffer.concat([PNG_OK, Buffer.alloc(FIRMA.maxBytes)]), /pesa demasiado/],
  ])('rechaza: %s', (_caso, bytes, mensaje) => expect(() => revisarFirma(bytes)).toThrow(mensaje));

  it('quita de la foto la ubicación, los comentarios y lo que haya después del final; conserva el giro', () => {
    const tiff = Buffer.alloc(26);
    tiff.write('II*\0', 0, 'latin1'); tiff.writeUInt32LE(8, 4); tiff.writeUInt16LE(1, 8);
    tiff.writeUInt16LE(0x0112, 10); tiff.writeUInt16LE(3, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt16LE(6, 18);
    const segmento = (m, d) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(d.length + 2, 2); return Buffer.concat([h, d]); };
    const conDatos = Buffer.concat([
      JPEG.subarray(0, 2), segmento(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from('UBICACION-FICTICIA')])),
      segmento(0xfe, Buffer.from('COMENTARIO-FICTICIO')), JPEG.subarray(2), Buffer.from('<script>COLA</script>'),
    ]);
    const r = revisarFirma(conDatos);
    expect(r.orientacion).toBe(6);
    expect(r.datos.toString('latin1')).not.toMatch(/UBICACION|COMENTARIO|COLA|Exif/);
  });

  it('una firma inválida o con el base64 dañado no llega al PDF', async () => {
    const f = contenidoDeEjemplo(1);
    for (const mala of [Buffer.from('no es una imagen').toString('base64'), `${f.profesional.firma.slice(0, -8)}`, `data:image/png;base64,${f.profesional.firma}`]) {
      f.profesional.firma = mala;
      await expect(generarFormulaPdf(f)).rejects.toMatchObject({ code: 'VALIDATION_ERROR', details: [{ campo: 'profesional.firma' }] });
    }
  });

  it('la firma en JPEG se imprime', async () => {
    const f = contenidoDeEjemplo(1);
    f.profesional.firma = JPEG.toString('base64');
    revisarReglas(await generar(f), f);
  });
});

describe('documento PDF', () => {
  it.each([[1, 1], [2, 1], [5, 2], [12, 3]])('con %i medicamentos ocupa %i página(s), en carta', async (n, total) => {
    const f = contenidoDeEjemplo(n);
    const r = await generar(f);
    expect(r.paginas).toHaveLength(total);
    expect(r.paginas[0].medidas).toEqual([0, 0, 612, 792]);
    revisarReglas(r, f);
    for (const m of f.medicamentos) expect(r.texto.split(m.nombre).length - 1).toBeGreaterThanOrEqual(1);
  });

  it('imprime lo mismo que la muestra aprobada', async () => {
    const { texto } = await generar(contenidoDeEjemplo(2), { ejemplo: true });
    for (const t of [
      'Fórmula veterinaria', 'Historia clínica HC-000057', 'Atención: 30 de diciembre de 2026 · Emitida: 30 dic 2026, 4:20 p. m.',
      'Felino, doméstico pelo corto', 'Hembra, 6 años y 4 meses', '4,2 kg, medido en esta visita', 'ninguna informada por el propietario. Revisado antes de formular.',
      'Tableta de 5 mg · Vía oral', 'Cantidad: 1 caja de 20 tabletas', '½ tableta (media)', '2 días (30 y 31 dic)', '4 días (1 al 4 ene)', 'Hasta el control del 13 ene',
      '6 días (30 dic al 4 ene)', 'Se puede reemplazar por: medicamento de ejemplo C, crema.', 'Miércoles 13 de enero de 2027', 'Tarjeta profesional 00000',
      'No reemplaza el recetario oficial de medicamentos de control especial.', 'EJEMPLO CON DATOS FICTICIOS. SIN VALIDEZ', 'Fórmula F-2026-000124 · Luna · Ejemplo sin validez',
    ]) expect(texto).toContain(t);
    expect(texto).not.toMatch(/https?:|www\./);
    expect(texto).not.toMatch(/ANULADA/);
  });

  it('tres etapas con la última indefinida; peso sin medir; alergias informadas', async () => {
    const f = contenidoDeEjemplo(1);
    f.medicamentos[0].etapas[2].duracion = { tipo: 'indefinida' };
    f.mascota.peso = { motivo_sin_peso: 'muy nerviosa' };
    f.alergias.lista = ['Alergia ficticia'];
    const { texto } = await generar(f);
    expect(texto).toContain('Tiempo indefinido, desde el 5 ene');
    expect(texto).toContain('No se pudo medir: muy nerviosa');
    expect(texto).toContain('Alergias: Alergia ficticia. Revisado antes de formular.');
  });

  it('lo opcional vacío no se imprime', async () => {
    const f = contenidoDeEjemplo(2);
    Object.assign(f, { diagnostico: '  ', antecedentes: null, pronostico: undefined, examenes_solicitados: [], recomendaciones: '\u200b', proximo_control: null });
    Object.assign(f.medicamentos[0], { nombre_comercial: '', concentracion: null, indicaciones: '' });
    f.medicamentos[0].etapas.pop();
    f.medicamentos[1].reemplazo = null;
    f.propietario.telefono = '';
    const { texto } = await generar(f);
    expect(texto).not.toMatch(/Detalles clínicos|Diagnóstico|Antecedentes|Pronóstico|Exámenes|Recomendaciones|Nota de compra|Próximo control|Indicaciones|reemplazar|Celular|undefined|null|· ·/);
    expect(texto).toContain('Tableta · Vía oral');
  });

  it('textos extremos: nada se sale del margen y no se pierde texto', async () => {
    const f = contenidoDeEjemplo(3);
    const W = (n) => 'W'.repeat(n);
    const renglonesCortos = Array.from({ length: 200 }, (_, i) => `r${i}`).join('\n');
    f.propietario = { nombre: W(120), documento: W(40), telefono: W(30), direccion: W(200) };
    Object.assign(f.mascota, { nombre: W(60), especie: W(30), raza: W(60), edad: W(60), peso: { motivo_sin_peso: W(200) } });
    Object.assign(f.empresa, { nombre: W(60), lema: W(80), razon_social: W(120) });
    f.alergias.lista = Array(20).fill(W(80));
    f.anulacion = { anulada_en: '2027-01-02T09:00:00-05:00', motivo: W(300) };
    Object.assign(f.medicamentos[0], { nombre: W(120), nombre_comercial: W(120), forma: W(60), concentracion: W(60), via: W(60), cantidad: { valor: 9999, unidad: W(80) }, indicaciones: W(800), reemplazo: W(300) });
    f.medicamentos[0].etapas = Array(6).fill({ dosis: W(120), frecuencia: W(120), duracion: { tipo: 'dias', dias: 730 } });
    Object.assign(f, { diagnostico: W(1000), recomendaciones: renglonesCortos });
    Object.assign(f.profesional, { nombre: W(120), titulo: W(60) });
    const r = await generar(f, { ejemplo: true });
    for (const [i, p] of r.paginas.entries()) {
      for (const t of p.tramos.filter((x) => !x.girado)) {
        expect(t.x).toBeGreaterThanOrEqual(45); expect(t.fin).toBeLessThanOrEqual(567.1); expect(t.y).toBeGreaterThan(18);
      }
      expect(p.texto).toContain(`Página ${i + 1} de ${r.paginas.length}`);
      expect(p.texto).toContain('SIN VALIDEZ');
    }
    for (let i = 0; i < 200; i += 1) expect(r.texto).toMatch(new RegExp(`\\br${i}\\b`));
    const conTarjeta = r.paginas.filter((p) => p.texto.includes('Tarjeta profesional'));
    expect(conTarjeta).toHaveLength(1);
    expect(conTarjeta[0].imagenes).toBe(1);
  });

  it('caracteres raros en datos que no escribió el profesional: se ven como «□» y el PDF abre', async () => {
    const f = contenidoDeEjemplo(1);
    f.mascota.nombre = 'Luna 🐾\u0000\u202e(ok) \\) 猫';
    const { texto } = await generar(f);
    expect(texto).toContain('Luna □(ok) \\) □');
  });

  // La firma puede caer en cualquier altura: se recorre todo el alto de la página renglón a renglón.
  it('a cualquier altura: firma, nombre y tarjeta juntos, y ningún medicamento partido', async () => {
    for (let n = 1; n <= 5; n += 1) {
      for (let lineas = 0; lineas <= 48; lineas += 3) {
        const f = contenidoDeEjemplo(n, { diagnostico: Array(lineas).fill('línea').join('\n'), antecedentes: null, examenes_solicitados: [] });
        const r = await generar(f);
        revisarReglas(r, f);
        f.medicamentos.forEach((m, i) => {
          const p = r.paginas.filter((x) => x.texto.includes(`${i + 1}. ${m.nombre}`));
          expect(p).toHaveLength(1);
          expect(r.texto).not.toContain('(continúa)');
        });
      }
    }
  }, 60000);

  it('anulada: marca, fecha y motivo; la marca va en todas las páginas y detrás del texto', async () => {
    const f = contenidoDeEjemplo(12, { anulacion: { anulada_en: '2027-01-02T09:05:00-05:00', motivo: 'Cantidad mal escrita' } });
    const r = await generar(f);
    expect(r.paginas[0].texto).toContain('FÓRMULA ANULADA el 2 ene 2027, 9:05 a. m. NO USAR.');
    expect(r.paginas[0].texto).toContain('Motivo: Cantidad mal escrita');
    for (const p of r.paginas) {
      expect(p.texto).toContain('FÓRMULA ANULADA');
      expect(p.tramos[0]).toMatchObject({ t: 'ANULADA', girado: true }); // lo primero que se pinta
    }
    revisarReglas(r, f);
  });

  it('sin firma: deja el espacio y conserva nombre y tarjeta', async () => {
    const f = contenidoDeEjemplo(2);
    delete f.profesional.firma;
    const r = await generar(f);
    revisarReglas(r, f);
    expect(r.texto).toContain('Firma:');
  });

  it('mismo contenido, mismos bytes; un cambio mínimo o anularla cambia la huella', async () => {
    const f = contenidoDeEjemplo(5);
    const original = await generarFormulaPdf(f);
    await new Promise((ok) => { setTimeout(ok, 1100); }); // si usara el reloj, el segundo cambiaría
    expect((await generarFormulaPdf(structuredClone(f))).equals(original)).toBe(true);
    expect(huellaPdf(original)).toMatch(/^[0-9a-f]{64}$/);
    f.medicamentos[4].cantidad.valor = 2;
    expect(huellaPdf(await generarFormulaPdf(f))).not.toBe(huellaPdf(original));
  });

  it('los metadatos solo llevan el consecutivo', async () => {
    const f = contenidoDeEjemplo(2);
    const pdf = await generarFormulaPdf(f);
    const { meta } = await leer(pdf);
    expect(meta.info).toMatchObject({ Title: 'Fórmula veterinaria F-2026-000124', CreationDate: 'D:20261230212000Z', Language: 'es-CO' });
    expect(meta.info).not.toHaveProperty('Author');
    // Lo que no va comprimido (metadatos, estructura, textos alternativos) tampoco nombra a nadie.
    for (const dato of [f.propietario.nombre, f.propietario.direccion, f.profesional.nombre, 'Luna', 'Medicamento']) expect(pdf.includes(dato)).toBe(false);
  });

  it('está etiquetado para lectores de pantalla', async () => {
    const { paginas } = await generar(contenidoDeEjemplo(2));
    const s = JSON.stringify(paginas[0].estructura);
    for (const rol of ['H1', 'H2', 'H3', 'Table', 'TR', 'TH', 'TD', 'L', 'LI', 'Figure']) expect(s).toContain(`"role":"${rol}"`);
    expect(s).toContain('Firma del profesional');
    expect(s.match(/"role":"TH"/g)).toHaveLength(8);
  });

  it('dos a la vez no se mezclan', async () => {
    const [a, b] = [contenidoDeEjemplo(1), contenidoDeEjemplo(1, { consecutivo: 'F-2026-000125' })];
    const [x, y] = await Promise.all([generar(a), generar(b)]);
    expect(x.texto).not.toContain('000125');
    expect(y.texto).not.toContain('000124');
  });

  it('la API no carga el generador al arrancar', () => {
    const codigo = `
      import { registerHooks } from 'node:module';
      const vistos = [];
      registerHooks({ load(url, ctx, next) { vistos.push(url); return next(url, ctx); } });
      await import(${JSON.stringify(new URL('../src/app.js', import.meta.url).href)});
      const antes = vistos.filter((u) => /pdfkit|fontkit/.test(u)).length;
      await import(${JSON.stringify(new URL('../src/modules/formulas/formulas.pdf.js', import.meta.url).href)});
      console.log(JSON.stringify([antes, vistos.length > 50, vistos.some((u) => /pdfkit|fontkit/.test(u))]));
      process.exit(0);`;
    const salida = execFileSync(process.execPath, ['--input-type=module', '-e', codigo], { env: process.env }).toString().trim().split('\n').at(-1);
    expect(JSON.parse(salida)).toEqual([0, true, false]);
  });
});

it('la firma de ejemplo es una imagen válida', () => expect(revisarFirma(Buffer.from(firmaDePrueba(), 'base64')).tipo).toBe('image/png'));

describe('Texto de la ficha junto a las alergias', () => {
  const ETIQUETA_FICHA = 'Informado en la ficha (alergias o condiciones médicas):';
  const conFicha = (ficha, lista = []) => ({ ...contenidoDeEjemplo(1), alergias: { lista, ficha, revisadas: true } });
  const anulacion = { anulada_en: '2027-01-02T09:05:00-05:00', motivo: 'Motivo de prueba' };

  it('solo el texto de la ficha: se imprime identificado y nunca dice «ninguna»', async () => {
    for (const f of [conFicha('Alergia a la penicilina'), { ...conFicha('Alergia a la penicilina.'), anulacion }]) {
      const { texto } = await generar(f);
      expect(texto).toContain(`${ETIQUETA_FICHA} Alergia a la penicilina.`);
      expect(texto).toContain('Revisado antes de formular.');
      expect(texto).not.toMatch(/ninguna|penicilina\.\./i);
      expect(texto).not.toContain('Alergias: '); // no se convierte en alergia registrada
    }
  });

  it('texto de la ficha y alergias registradas: salen los dos, cada uno con su nombre', async () => {
    const { texto } = await generar(conFicha('Alergia a la penicilina', ['Alergia ficticia']));
    expect(texto).toContain('Alergias: Alergia ficticia.');
    expect(texto).toContain(`${ETIQUETA_FICHA} Alergia a la penicilina.`);
    expect(texto).not.toMatch(/ninguna/i);
    expect(texto.split('Revisado antes de formular.').length - 1).toBe(1);
  });

  it('sin ninguno de los dos (o con la ficha en blanco) dice que el propietario no informó', async () => {
    for (const ficha of [undefined, null, '   ']) {
      const { texto } = await generar(conFicha(ficha));
      expect(texto).toContain('Alergias: ninguna informada por el propietario. Revisado antes de formular.');
      expect(texto).not.toContain(ETIQUETA_FICHA);
    }
  });

  it('un texto largo sale completo, repartido en las páginas que haga falta', async () => {
    const renglones = Array.from({ length: 90 }, (_, i) => `Dato ficticio número ${i}.`);
    const f = conFicha(renglones.join('\n'));
    const pdf = await generar(f);
    for (const r of renglones) expect(pdf.texto).toContain(r);
    expect(pdf.paginas.length).toBeGreaterThan(1);
    expect(pdf.paginas[0].texto).toContain(renglones[0]); // empieza en la primera página, no se aparta entero
    revisarReglas(pdf, f);
  });

  it('lo que no se podría imprimir entero se rechaza: nunca se corta', async () => {
    await expect(generarFormulaPdf(conFicha('palabra '.repeat(600)))).rejects.toMatchObject({
      code: 'VALIDATION_ERROR', details: [expect.objectContaining({ campo: 'alergias.ficha' })],
    });
  });
});
