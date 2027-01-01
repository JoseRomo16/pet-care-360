// Fórmula veterinaria en PDF (spec features/14-formula-medica.md). Función pura: recibe el contenido y devuelve los bytes; no toca la
// base, ni la red, ni el reloj. pdfkit y las fuentes se cargan en el primer uso, no al arrancar la API.
//
// Cómo se arma: todo son «filas» medidas antes de pintar. Una fila que no cabe pasa entera a la página siguiente; si es más alta que
// una página, se parte por renglones. `juntas` mantiene varias filas en la misma página si caben (cada medicamento; la firma).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AppError } from '../../utils/AppError.js';
import { contenidoFormulaSchema } from './formulas.schema.js';
import { calcularEtapas, nombreEtapa, textoDuracion } from './formulas.etapas.js';
import { IMPRIMIBLE, fechaConDia, fechaHora, fechaLarga, numero, paraImprimir } from './formulas.texto.js';
import { revisarFirma } from './formulas.firma.js';

const FUENTES = { normal: 'Inter-Regular', fuerte: 'Inter-SemiBold', titulo: 'BricolageGrotesque-Bold' };
const TINTA = '#26332F';
const PINO = '#173F35';
const GRIS = '#4B5A54';
const LINEA = '#9FB3AB';
const LINEA_SUAVE = '#D3DED9';

const HOJA = { ancho: 612, alto: 792 }; // carta
const X = 45.35;
const ANCHO = HOJA.ancho - 2 * X;
const ARRIBA = 34;
const LIMITE = HOJA.alto - 44; // el pie va debajo
const T = 9.2;
const RENGLON = 12.5;

const e = (f = 'normal', c = TINTA, t = T) => ({ f, c, t });
const NORMAL = e();
const FUERTE = e('fuerte');
const ETIQUETA = e('normal', GRIS);
const CHICO = e('normal', GRIS, 8.6);

let cargado = null;
function cargar() {
  cargado ??= (async () => {
    const [{ default: PDFDocument }, ...ttf] = await Promise.all([
      import('pdfkit'),
      ...Object.values(FUENTES).map((n) => readFile(new URL(`./fuentes/${n}.ttf`, import.meta.url))),
    ]);
    return { PDFDocument, fuentes: Object.fromEntries(Object.keys(FUENTES).map((k, i) => [k, ttf[i]])) };
  })().catch((err) => { cargado = null; throw err; }); // un fallo de lectura no queda guardado
  return cargado;
}

/** Valida y limpia el contenido. Devuelve lo que se debe guardar e imprimir, o lanza 400 VALIDATION_ERROR con `details` por campo. */
export function validarContenidoFormula(contenido) {
  const r = contenidoFormulaSchema.safeParse(contenido);
  if (r.success) return r.data;
  throw AppError.validation('Revisa los datos de la fórmula', r.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })));
}

/** Huella SHA-256 (hexadecimal) de los bytes del PDF, para guardarla al emitir y detectar cambios. */
export const huellaPdf = (pdf) => createHash('sha256').update(pdf).digest('hex');

/**
 * Genera el PDF de una fórmula. El mismo contenido da los mismos bytes (la fecha del documento sale del contenido).
 * `ejemplo: true` agrega la franja «EJEMPLO… SIN VALIDEZ» en todas las páginas; `borrador: true`, la de la vista previa.
 */
export async function generarFormulaPdf(contenido, { ejemplo = false, borrador = false } = {}) {
  const f = validarContenidoFormula(contenido);
  const { PDFDocument, fuentes } = await cargar();
  const doc = new PDFDocument({
    size: [HOJA.ancho, HOJA.alto], margin: 0, autoFirstPage: false, bufferPages: true,
    pdfVersion: '1.7', tagged: true, lang: 'es-CO', displayTitle: true,
    info: {
      Title: `Fórmula veterinaria ${f.consecutivo}`, // sin nombres ni otros datos personales
      Producer: 'PetCare 360', Creator: 'PetCare 360',
      CreationDate: new Date(f.anulacion?.anulada_en ?? f.emitida_en),
    },
  });
  const partes = [];
  const listo = new Promise((ok, mal) => { doc.on('data', (d) => partes.push(d)); doc.on('end', ok); doc.on('error', mal); });
  for (const [nombre, datos] of Object.entries(fuentes)) doc.registerFont(nombre, datos);
  componer(doc, f, { ejemplo, borrador });
  doc.end();
  await listo;
  return Buffer.concat(partes);
}

function componer(doc, f, { ejemplo, borrador }) {
  let y = 0;
  let alContinuar = null; // qué repetir arriba si el bloque actual sigue en otra página

  // ── Texto ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const ancho = (t, s) => doc.font(s.f).fontSize(s.t).widthOfString(t);

  /** Parte una palabra sin espacios en trozos que quepan. */
  function trozos(palabra, s, max) {
    const letras = [...palabra];
    const r = [];
    while (letras.length) {
      let n = 1;
      while (n < letras.length && ancho(letras.slice(0, n + 1).join(''), s) <= max) n += 1;
      r.push(letras.splice(0, n).join(''));
    }
    return r;
  }

  /** Reparte tramos `[texto, estilo]` en renglones de `max` puntos: `[[{ t, s, w }]]`. */
  function renglones(tramos, max) {
    const lineas = [[]];
    let usado = 0;
    const poner = (t, s, w) => {
      const linea = lineas.at(-1);
      const previo = linea.at(-1);
      if (previo?.s === s) { previo.t += t; previo.w += w; } else linea.push({ t, s, w });
      usado += w;
    };
    const saltar = () => { lineas.push([]); usado = 0; };
    for (const [texto, s] of tramos) {
      for (const pieza of paraImprimir(texto).split(/(\n| +)/)) {
        if (!pieza) continue;
        if (pieza === '\n') { saltar(); continue; }
        const w = ancho(pieza, s);
        if (pieza[0] === ' ') { if (usado) poner(pieza, s, w); continue; }
        if (usado && usado + w > max) saltar();
        if (w <= max) { poner(pieza, s, w); continue; }
        trozos(pieza, s, max).forEach((t, i) => { if (i) saltar(); poner(t, s, ancho(t, s)); });
      }
    }
    for (const linea of lineas) { // el espacio del final no cuenta (importa al alinear a la derecha)
      const u = linea.at(-1);
      if (u?.t.endsWith(' ')) { u.t = u.t.trimEnd(); u.w = ancho(u.t, u.s); if (!u.t) linea.pop(); }
    }
    return lineas;
  }

  const escribir = (t, s, x, base) => doc.font(s.f).fontSize(s.t).fillColor(s.c).text(t, x, base, { baseline: 'alphabetic', lineBreak: false });
  function pintarRenglon(linea, x, base, max, alinear) {
    const total = linea.reduce((n, p) => n + p.w, 0);
    let cx = alinear === 'der' ? x + max - total : alinear === 'centro' ? x + (max - total) / 2 : x;
    for (const p of linea) { escribir(p.t, p.s, cx, base); cx += p.w; }
  }

  // ── Etiquetas para lectores de pantalla ──────────────────────────────────────────────────────────────────────────
  const raiz = doc.struct('Document');
  doc.addStructure(raiz);
  const nodo = (tipo, padre = raiz, opciones = {}) => { const n = doc.struct(tipo, opciones); padre.add(n); return n; };
  function marcar(n, pintar) {
    const c = doc.markStructureContent(n.dictionary.data.S);
    pintar();
    doc.endMarkedContent();
    n.add(c);
  }
  function adorno(pintar) { doc.markContent('Artifact', { type: 'Layout' }); pintar(); doc.endMarkedContent(); }
  const raya = (x1, x2, yy, grosor, color) => adorno(() => doc.moveTo(x1, yy).lineTo(x2, yy).lineWidth(grosor).strokeColor(color).stroke());

  // ── Filas ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // celda: { tramos, nodo (null = adorno), x, max, alinear }. fila: { celdas, antes, despues, renglon, t, raya, marco }.
  function fila(celdas, { antes = 0, despues = 0, renglon = RENGLON, t = T, raya: r = null, marco = 0, partible = false } = {}) {
    const cs = celdas.map((c) => {
      const x = (c.x ?? 0) + X + (marco ? 8 : 0);
      const max = c.max ?? X + ANCHO - x - (marco ? 8 : 0);
      return { ...c, x, max, lineas: renglones(c.tramos, max) };
    });
    const n = Math.max(1, ...cs.map((c) => c.lineas.length));
    return { cs, n, antes, despues, renglon, t, raya: r, marco, partible, alto: antes + n * renglon + despues };
  }

  function pintarFila(q, desde = 0, hasta = q.n) {
    q.pintada = hasta === q.n;
    if (q.raya) raya(X, X + ANCHO, y, q.raya[0], q.raya[1]);
    if (q.marco) {
      const alto = q.antes + (hasta - desde) * q.renglon + q.despues;
      adorno(() => doc.rect(X, y, ANCHO, alto).lineWidth(q.marco).strokeColor(q.marco > 1 ? TINTA : PINO).stroke());
    }
    y += q.antes;
    for (const c of q.cs) {
      const visibles = c.lineas.slice(desde, hasta);
      if (!visibles.some((l) => l.length)) continue;
      const pintar = () => visibles.forEach((l, i) => pintarRenglon(l, c.x, y + i * q.renglon + q.renglon / 2 + q.t * 0.36, c.max, c.alinear));
      if (c.nodo) marcar(c.nodo, pintar); else adorno(pintar);
    }
    y += (hasta - desde) * q.renglon + q.despues;
  }

  function avanzar(q) {
    if (y + q.alto <= LIMITE) { if (q.pintar) q.pintar(); else pintarFila(q); return; }
    // Pasa entera a otra página. Se parte por renglones si ni así cabe, o si es un párrafo largo y aquí entran al menos tres.
    const caben = () => Math.floor((LIMITE - y - q.antes - q.despues) / q.renglon);
    const partir = q.partible && q.n > 6 && caben() >= 3;
    if (!partir && q.alto <= LIMITE - inicioContinuacion) nuevaPagina();
    if (y + q.alto <= LIMITE) { if (q.pintar) q.pintar(); else pintarFila(q); return; }
    for (let i = 0; i < q.n;) {
      let k = Math.min(caben(), q.n - i);
      if (q.n - i - k === 1 && k > 2) k -= 1; // sin un renglón suelto en la otra página
      if (k < 1) { nuevaPagina(); continue; }
      pintarFila(q, i, i + k);
      i += k;
      if (i < q.n) nuevaPagina();
    }
  }

  /** Pinta varias filas en la misma página si caben juntas en una; si no, las deja correr. */
  function juntas(filas, continuar = null) {
    const alto = filas.reduce((n, q) => n + q.alto, 0);
    alContinuar = null;
    if (y + alto > LIMITE && alto <= LIMITE - inicioContinuacion) nuevaPagina();
    alContinuar = continuar;
    filas.forEach(avanzar);
    alContinuar = null;
  }

  // ── Páginas ──────────────────────────────────────────────────────────────────────────────────────────────────────
  let inicioContinuacion = 0;
  const FRANJA = e('fuerte', TINTA, 8.8);
  const franja = (texto, conNodo) => fila([{ tramos: [[texto, FRANJA]], nodo: conNodo ? nodo('P') : null, alinear: 'centro' }], { antes: 4, despues: 4, marco: 1.4, t: 8.8 });

  function abrirPagina() {
    doc.addPage();
    y = ARRIBA;
    if (!f.anulacion) return;
    // Marca al fondo, en gris claro y pintada ANTES que el texto: no lo tapa ni al imprimir en blanco y negro.
    adorno(() => {
      doc.save().rotate(-52, { origin: [HOJA.ancho / 2, HOJA.alto / 2] });
      const s = e('titulo', '#E4E4E4', 128);
      escribir('ANULADA', s, (HOJA.ancho - ancho('ANULADA', s)) / 2, HOJA.alto / 2 + 45);
      doc.restore();
    });
  }

  function encabezadoMinimo() {
    pintarFila(fila([
      { tramos: [[f.empresa.nombre, FUERTE], [` · Fórmula veterinaria ${f.consecutivo} · Historia clínica ${f.historia_clinica}`, CHICO]], nodo: null },
    ], { despues: 4 }));
    raya(X, X + ANCHO, y, 1, PINO);
    y += 8;
    const avisos = [f.anulacion && 'FÓRMULA ANULADA. NO USAR', ejemplo && 'EJEMPLO CON DATOS FICTICIOS. SIN VALIDEZ', borrador && 'BORRADOR. SIN VALIDEZ'].filter(Boolean);
    if (avisos.length) { pintarFila(franja(avisos.join(' · '), false)); y += 6; }
  }

  function nuevaPagina() {
    abrirPagina();
    encabezadoMinimo();
    alContinuar?.();
  }
  // Alto del encabezado mínimo, sin pintarlo: el texto fijo más la franja, si la hay.
  inicioContinuacion = ARRIBA + fila([{ tramos: [[f.empresa.nombre, FUERTE], [` · Fórmula veterinaria ${f.consecutivo} · Historia clínica ${f.historia_clinica}`, CHICO]] }], { despues: 4 }).alto + 8
    + (f.anulacion || ejemplo || borrador ? RENGLON + 14 : 0);

  const titulo = (texto, antes = 12) => fila([{ tramos: [[texto, e('titulo', PINO, 12)]], nodo: nodo('H2') }], { antes, despues: 4, renglon: 14, t: 12 });
  /** Lista «dato: valor» accesible. `datos` = [[etiqueta, texto]]; devuelve celdas por fila. */
  function lista(datos, { x = 0, etiqueta, max, estilo }) {
    if (!datos.length) return [];
    const l = nodo('L');
    return datos.map(([k, v]) => {
      const li = nodo('LI', l);
      return [
        { tramos: [[k, ETIQUETA]], nodo: nodo('Lbl', li), x, max: etiqueta - 6 },
        { tramos: [[v, estilo]], nodo: nodo('LBody', li), x: x + etiqueta, max: max - etiqueta },
      ];
    });
  }

  // ── Página 1: encabezado ─────────────────────────────────────────────────────────────────────────────────────────
  abrirPagina();
  const izq = { x: 0, max: ANCHO * 0.42 };
  const der = { x: ANCHO * 0.44, max: ANCHO * 0.56, alinear: 'der' };
  const h1 = nodo('H1');
  // Bricolage solo trae letras latinas básicas; un nombre con otras se escribe con Inter.
  const estiloMarca = e([...f.empresa.nombre].every((c) => c.codePointAt(0) < 0x100 && IMPRIMIBLE.test(c)) ? 'titulo' : 'fuerte', PINO, 15);
  pintarFila(fila([
    { ...izq, tramos: [[f.empresa.nombre, estiloMarca]], nodo: nodo('P') },
    { ...der, tramos: [['Fórmula veterinaria', e('titulo', PINO, 21)]], nodo: h1 },
  ], { renglon: 22, t: 21 }));
  pintarFila(fila([
    { ...izq, tramos: [[f.empresa.lema ?? '', CHICO]], nodo: f.empresa.lema ? nodo('P') : null },
    { ...der, tramos: [[f.consecutivo, FUERTE], [` · Historia clínica ${f.historia_clinica}`, NORMAL]], nodo: nodo('P') },
  ]));
  const datosEmpresa = [f.empresa.razon_social, f.empresa.nit && `NIT ${f.empresa.nit}`, f.empresa.telefono].filter(Boolean).join(' · ');
  pintarFila(fila([
    { ...izq, tramos: [[datosEmpresa, CHICO]], nodo: datosEmpresa ? nodo('P') : null },
    { ...der, tramos: [[`Atención: ${fechaLarga(f.fecha_atencion)} · Emitida: ${fechaHora(f.emitida_en)}`, CHICO]], nodo: nodo('P') },
  ], { despues: 8 }));
  raya(X, X + ANCHO, y, 1.5, PINO);
  y += 9;

  if (f.anulacion) {
    pintarFila(fila([{
      tramos: [[`FÓRMULA ANULADA el ${fechaHora(f.anulacion.anulada_en)} NO USAR.\n`, FRANJA], ['Motivo: ', FRANJA], [f.anulacion.motivo, NORMAL]],
      nodo: nodo('P'), alinear: 'centro',
    }], { antes: 5, despues: 5, marco: 1.4 }));
    y += 6;
  }
  if (ejemplo) { pintarFila(franja('EJEMPLO CON DATOS FICTICIOS. SIN VALIDEZ. NO USAR PARA COMPRAR NI ADMINISTRAR MEDICAMENTOS', true)); y += 6; }
  if (borrador) { pintarFila(franja('BORRADOR PARA REVISAR. NO ES UNA FÓRMULA Y NO TIENE VALIDEZ', true)); y += 6; }

  // ── Propietario y mascota ────────────────────────────────────────────────────────────────────────────────────────
  const { propietario: p, mascota: m } = f;
  const mitad = (ANCHO - 22) / 2;
  const xMascota = mitad + 22;
  const columna = { etiqueta: 78, max: mitad, estilo: FUERTE };
  // Los nodos se crean en orden de lectura (todo el propietario, luego la mascota) aunque se pinten a la par.
  const h2Propietario = nodo('H2');
  const filasPropietario = lista([
    ['Nombre', p.nombre], ['Documento', p.documento], p.telefono && ['Celular', p.telefono], p.direccion && ['Dirección', p.direccion],
  ].filter(Boolean), columna);
  const h2Mascota = nodo('H2');
  const filasMascota = lista([
    ['Nombre', m.nombre], [m.raza ? 'Especie y raza' : 'Especie', [m.especie, m.raza].filter(Boolean).join(', ')],
    [m.edad ? 'Sexo y edad' : 'Sexo', [m.sexo === 'H' ? 'Hembra' : 'Macho', m.edad].filter(Boolean).join(', ')],
    ['Peso', 'kg' in m.peso ? `${numero(m.peso.kg)} kg, medido en esta visita` : `No se pudo medir: ${m.peso.motivo_sin_peso}`],
  ], { ...columna, x: xMascota });
  const estiloH2 = e('titulo', PINO, 12);
  pintarFila(fila([
    { tramos: [['Propietario', estiloH2]], nodo: h2Propietario }, { tramos: [['Mascota', estiloH2]], nodo: h2Mascota, x: xMascota },
  ], { antes: 3, despues: 4, renglon: 14, t: 12 }));
  // Cada columna baja a su ritmo: una dirección larga no separa los datos de la mascota. Si alguna no cabe en lo que queda de página
  // (solo con textos extremos), se pintan a la par, fila por fila, que sí sabe pasar de página.
  const columnas = [filasPropietario, filasMascota].map((cs) => cs.map((c) => fila(c, { despues: 2 })));
  const altoColumnas = Math.max(...columnas.map((qs) => qs.reduce((n, q) => n + q.alto, 0)));
  if (y + altoColumnas <= LIMITE) {
    const inicio = y;
    for (const qs of columnas) { y = inicio; qs.forEach((q) => pintarFila(q)); }
    y = inicio + altoColumnas;
  } else {
    filasMascota.forEach((c, i) => avanzar(fila([...(filasPropietario[i] ?? []), ...c], { despues: 2 }))); // la mascota siempre trae cuatro
  }
  y += 8;
  // Con texto en la ficha nunca se dice «ninguna»: se imprime tal cual, aparte de las alergias registradas.
  const { lista: alergias, ficha } = f.alergias;
  const tramosAlergias = [];
  if (alergias.length) tramosAlergias.push(['Alergias: ', FUERTE], [`${alergias.join('; ')}.`, FUERTE]);
  if (ficha) {
    tramosAlergias.push([`${alergias.length ? '\n' : ''}Informado en la ficha (alergias o condiciones médicas): `, FUERTE],
      [/[.!?]$/.test(ficha) ? ficha : `${ficha}.`, FUERTE]);
  }
  if (!tramosAlergias.length) tramosAlergias.push(['Alergias: ', FUERTE], ['ninguna informada por el propietario.', NORMAL]);
  tramosAlergias.push([' Revisado antes de formular.', NORMAL]);
  // Partible: un texto largo sigue en la página siguiente en vez de salirse de la hoja.
  avanzar(fila([{ nodo: nodo('P'), tramos: tramosAlergias }], { antes: 5, despues: 5, marco: 1, partible: true }));

  // ── Medicamentos ─────────────────────────────────────────────────────────────────────────────────────────────────
  const COLS = [[0, 0.15], [0.15, 0.27], [0.42, 0.28], [0.7, 0.3]].map(([a, b]) => ({ x: ANCHO * a, max: ANCHO * b - 8 }));
  const TITULO_TABLA = e('fuerte', GRIS, 8.6);
  const filaTitulos = (tr) => fila(['Etapa', 'Dosis', 'Frecuencia', 'Duración'].map((t, i) => (
    { ...COLS[i], tramos: [[t, TITULO_TABLA]], nodo: tr && nodo('TH', tr, { scope: 'Column' }) })), { antes: 2.5, despues: 2.5 });

  f.medicamentos.forEach((med, i) => {
    const filas = [];
    if (i === 0) filas.push(titulo('Medicamentos'));
    const cant = [['Cantidad: ', NORMAL], [`${numero(med.cantidad.valor)} ${med.cantidad.unidad}`, FUERTE]];
    const anchoCant = Math.min(ANCHO * 0.4, cant.reduce((n, [t, s]) => n + ancho(t, s), 0) + 1);
    const nombre = `${i + 1}. ${med.nombre}`;
    const FUERTE_MED = e('fuerte', PINO, 11);
    filas.push(fila([
      { tramos: [[nombre, FUERTE_MED]], nodo: nodo('H3'), max: ANCHO - anchoCant - 14 },
      { tramos: cant, nodo: nodo('P'), x: ANCHO - anchoCant, max: anchoCant, alinear: 'der' },
    ], { antes: 8, renglon: 14, t: 10.5, raya: [0.75, LINEA] }));
    // «Tableta de 5 mg», «Crema al 2 %», «Jarabe, uso infantil»
    const c = med.concentracion;
    const presentacion = !c ? med.forma : `${med.forma}${/^\d[\d.,]* ?%/.test(c) ? ' al ' : /^\d/.test(c) ? ' de ' : ', '}${c}`;
    filas.push(fila([{ tramos: [[[med.nombre_comercial, presentacion, med.via].filter(Boolean).join(' · '), NORMAL]], nodo: nodo('P') }], { despues: 4 }));

    const tabla = nodo('Table');
    const titulos = filaTitulos(nodo('TR', tabla));
    filas.push(titulos);
    const fechas = calcularEtapas(med.inicio, med.etapas, f.proximo_control ?? null);
    med.etapas.forEach((etapa, k) => {
      const tr = nodo('TR', tabla);
      const celdas = [nombreEtapa(k, med.etapas.length), etapa.dosis, etapa.frecuencia, textoDuracion(fechas[k], f.fecha_atencion)];
      filas.push(fila(celdas.map((t, j) => ({ ...COLS[j], tramos: [[t, NORMAL]], nodo: nodo('TD', tr) })), { antes: 2.5, despues: 2.5, raya: [0.5, LINEA_SUAVE] }));
    });
    const ultimaEtapa = filas.at(-1);
    const notas = [['Indicaciones: ', med.indicaciones], ['Se puede reemplazar por: ', med.reemplazo]].filter(([, v]) => v);
    for (const [k, v] of notas) filas.push(fila([{ tramos: [[k, ETIQUETA], [v, NORMAL]], nodo: nodo('P') }], { antes: 3 }));
    filas.at(-1).despues += 9;
    filas.at(-1).alto += 9;

    juntas(filas, () => {
      pintarFila(fila([{ tramos: [[nombre, e('fuerte', PINO, T)], [' (continúa)', CHICO]], nodo: null }], { despues: 2 }));
      if (titulos.pintada && !ultimaEtapa.pintada) pintarFila(filaTitulos(null)); // solo si se partió la tabla
    });
  });
  raya(X, X + ANCHO, y, 0.75, LINEA);

  // ── Detalles clínicos y firma ────────────────────────────────────────────────────────────────────────────────────
  const examenes = f.examenes_solicitados.map((x) => `${x.nombre.replace(/\.$/, '')}.${x.nota ? ` ${x.nota}` : ''}`).join('\n');
  const detalles = [
    ['Diagnóstico', f.diagnostico], ['Antecedentes', f.antecedentes], ['Pronóstico', f.pronostico], ['Exámenes solicitados', examenes],
    ['Recomendaciones', f.recomendaciones], ['Nota de compra', f.nota_compra], ['Próximo control', f.proximo_control && fechaConDia(f.proximo_control)],
  ].filter(([, v]) => v);
  const filasDetalle = [];
  if (detalles.length) {
    const h2 = titulo('Detalles clínicos');
    filasDetalle.push(h2, ...lista(detalles, { etiqueta: 120, max: ANCHO, estilo: NORMAL }).map((c) => fila(c, { despues: 4, partible: true })));
  }
  const firma = bloqueFirma();
  // El título no se queda solo al final de una página, ni la firma sola en la última: cada uno viaja con su vecino.
  if (filasDetalle.length > 2) {
    juntas(filasDetalle.slice(0, 2));
    filasDetalle.slice(2, -1).forEach(avanzar);
    juntas([filasDetalle.at(-1), firma]);
  } else juntas([...filasDetalle, firma]);
  // Si el último dato es tan largo que no cabe con la firma en una página, `juntas` los deja correr: la firma sigue entera.

  function bloqueFirma() {
    const pro = f.profesional;
    const cuadro = 46;
    const figura = pro.firma ? nodo('Figure', raiz, { alt: 'Firma del profesional', placement: 'Block' }) : null;
    const quien = fila([
      { tramos: [[`${pro.nombre}\n`, FUERTE], [`${pro.titulo}\nTarjeta profesional ${pro.tarjeta}`, NORMAL]], nodo: nodo('P'), max: mitad },
      { tramos: [['No reemplaza el recetario oficial de medicamentos de control especial. Si tienes dudas, escribe en «Necesito ayuda» dentro de la app.', CHICO]], nodo: nodo('P'), x: xMascota },
    ], { antes: 4 });
    return {
      n: 1, alto: 12 + cuadro + quien.alto,
      pintar() {
        y += 12;
        if (figura) {
          const r = revisarFirma(Buffer.from(pro.firma, 'base64'));
          const img = doc.openImage(r.datos);
          img.orientation = r.orientacion; // el EXIF se quitó: se conserva solo el giro de la foto
          marcar(figura, () => doc.image(img, X, y, { fit: [Math.min(mitad, 190), cuadro - 3], valign: 'bottom' }));
        } else {
          adorno(() => escribir('Firma:', CHICO, X, y + 9)); // espacio para firmar a mano
        }
        y += cuadro;
        raya(X, X + mitad, y, 0.75, TINTA);
        pintarFila(quien);
      },
    };
  }

  // ── Pie de todas las páginas ─────────────────────────────────────────────────────────────────────────────────────
  const { count } = doc.bufferedPageRange();
  const PIE = e('normal', GRIS, 8);
  const marcas = [f.anulacion && 'ANULADA', ejemplo && 'Ejemplo sin validez', borrador && 'Borrador sin validez'];
  let pie = paraImprimir([`Fórmula ${f.consecutivo}`, m.nombre, ...marcas].filter(Boolean).join(' · '));
  if (ancho(pie, PIE) > ANCHO - 90) {
    pie = paraImprimir([`Fórmula ${f.consecutivo}`, ...marcas].filter(Boolean).join(' · '));
  }
  for (let i = 0; i < count; i += 1) {
    doc.switchToPage(i);
    doc.markContent('Artifact', { type: 'Pagination' });
    const n = `Página ${i + 1} de ${count}`;
    escribir(pie, PIE, X, HOJA.alto - 20);
    escribir(n, PIE, X + ANCHO - ancho(n, PIE), HOJA.alto - 20);
    doc.endMarkedContent();
  }
}
