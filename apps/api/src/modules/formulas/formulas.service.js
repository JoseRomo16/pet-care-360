// Fórmula veterinaria (spec features/14-formula-medica.md): quién formula, quién lee, numeración, emisión, anulación y firma.
// El contenido y el PDF tienen datos personales y de salud: no se escriben en registros ni en mensajes de error.
import { createHash } from 'node:crypto';
import { query, withTransaction } from '../../config/db.js';
import { empresa } from '../../config/empresa.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { accesoSalud, VETERINARIO, DIAS_ACCESO_TRAS_VISITA } from '../salud/acceso.js';
import { generarFormulaPdf, huellaPdf, validarContenidoFormula } from './formulas.pdf.js';
import { calcularEtapas, diaEnColombia } from './formulas.etapas.js';
import { FirmaInvalida, revisarFirma } from './formulas.firma.js';

const NO_ENCONTRADA = 'Fórmula no encontrada';
const CITA_NO_ENCONTRADA = 'Cita no encontrada';

// Generar de a una: el PDF ocupa memoria y el servidor tiene poca. También ordena un doble toque dentro de este proceso.
let cola = Promise.resolve();
function enTurno(fn) {
  const turno = cola.then(fn);
  cola = turno.catch(() => {});
  return turno;
}

const restarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

async function fichaPersonal(user, db = { query }) {
  const r = await db.query(
    `SELECT id_personal, cargo, tarjeta_profesional, nombres || ' ' || apellidos AS nombre FROM personal WHERE id_usuario = $1`, [user.id]);
  if (r.rowCount === 0) throw AppError.sinPermiso('El usuario no está enlazado a una ficha de personal');
  return r.rows[0];
}

const SOLO_VETERINARIO = 'Solo un médico veterinario puede formular';
async function veterinario(user, db) {
  const yo = await fichaPersonal(user, db);
  if (yo.cargo !== VETERINARIO) throw AppError.sinPermiso(SOLO_VETERINARIO);
  return yo;
}

/** La cita de ESTE profesional, con lo que se imprime. De otro profesional o inexistente → 404. */
async function citaPropia(db, user, idCita, { bloquear = false } = {}) {
  const yo = await fichaPersonal(user, db);
  const r = await db.query(
    `SELECT c.id_cita, c.id_mascota, c.id_personal, c.estado, c.fecha,
            m.nombre AS mascota, m.especie, m.raza, m.sexo, m.fecha_nacimiento, m.peso_kg, m.condiciones_medicas,
            u.nombres || ' ' || u.apellidos AS propietario, u.tipo_documento, u.numero_documento, u.telefono, u.direccion, u.ciudad
       FROM cita c JOIN mascota m ON m.id_mascota = c.id_mascota JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE c.id_cita = $1${bloquear ? ' FOR UPDATE OF c' : ''}`, [idCita]);
  const cita = r.rows[0];
  if (!cita || cita.id_personal !== yo.id_personal) throw AppError.noEncontrado(CITA_NO_ENCONTRADA);
  if (yo.cargo !== VETERINARIO) throw AppError.sinPermiso(SOLO_VETERINARIO);
  return { cita, yo };
}

/** Por qué no se puede formular en esta visita; null si se puede. */
function noDisponible(cita, hoy = ahoraNegocio().fecha) {
  if (!['Confirmada', 'Realizada'].includes(cita.estado)) return 'Solo se formula en una visita confirmada o realizada.';
  if (cita.fecha > hoy) return 'Podrás formular desde el día de la visita.';
  // También para una «Confirmada» que nadie cerró.
  return cita.fecha >= restarDias(hoy, DIAS_ACCESO_TRAS_VISITA) ? null : `Pasaron más de ${DIAS_ACCESO_TRAS_VISITA} días desde la visita.`;
}
const exigirDisponible = (cita) => {
  const motivo = noDisponible(cita);
  if (motivo) throw AppError.negocio('FORMULA_NO_DISPONIBLE', motivo);
};

function edadTexto(nacimiento, hoy) {
  if (!nacimiento) return undefined;
  const [a, m, d] = String(nacimiento).split('-').map(Number);
  const [a2, m2, d2] = hoy.split('-').map(Number);
  const meses = (a2 - a) * 12 + (m2 - m) - (d2 < d ? 1 : 0);
  if (meses < 1) return 'menos de 1 mes';
  const n = (v, uno, varios) => v && `${v} ${v === 1 ? uno : varios}`;
  return [n(Math.floor(meses / 12), 'año', 'años'), n(meses % 12, 'mes', 'meses')].filter(Boolean).join(' y ');
}

const alergiasDeFicha = async (db, idMascota) => (await db.query(
  `SELECT descripcion, origen FROM condicion_mascota WHERE id_mascota = $1 AND activa AND tipo = 'alergia' ORDER BY id_condicion`, [idMascota])).rows;

/** El contenido completo, con lo que pone la API (nunca lo que diga el envío sobre propietario, mascota o profesional). */
async function armarContenido(db, { cita, yo, datos, consecutivo, emitidaEn, firma }) {
  const emision = diaEnColombia(emitidaEn);
  const registradas = (await alergiasDeFicha(db, cita.id_mascota)).map((a) => a.descripcion);
  const conocidas = new Set(registradas.map((a) => a.toLocaleLowerCase('es')));
  const nuevas = datos.alergias_adicionales.filter((a) => !conocidas.has(a.toLocaleLowerCase('es')) && conocidas.add(a.toLocaleLowerCase('es')));
  const { diagnostico, antecedentes, pronostico, recomendaciones, nota_compra: notaCompra, proximo_control: control } = datos;
  const contenido = validarContenidoFormula({
    version: 1,
    consecutivo,
    historia_clinica: `HC-${String(cita.id_mascota).padStart(6, '0')}`,
    fecha_atencion: cita.fecha,
    emitida_en: emitidaEn,
    empresa: {
      nombre: 'PetCare 360', lema: 'Atención veterinaria a domicilio', razon_social: empresa.razonSocial, nit: empresa.nit,
    },
    propietario: {
      nombre: cita.propietario, documento: `${cita.tipo_documento} ${cita.numero_documento}`, telefono: cita.telefono,
      direccion: [cita.direccion, cita.ciudad].filter(Boolean).join(', ').slice(0, 200),
    },
    mascota: {
      nombre: cita.mascota, especie: cita.especie, raza: cita.raza, sexo: cita.sexo, edad: edadTexto(cita.fecha_nacimiento, emision),
      peso: datos.peso_kg != null ? { kg: datos.peso_kg } : { motivo_sin_peso: datos.motivo_sin_peso },
    },
    alergias: { lista: [...registradas, ...nuevas], ficha: cita.condiciones_medicas, revisadas: true },
    medicamentos: datos.medicamentos.map((m) => ({ ...m, inicio: m.inicio ?? emision })),
    diagnostico, antecedentes, pronostico, recomendaciones, nota_compra: notaCompra, proximo_control: control,
    examenes_solicitados: datos.examenes_solicitados ?? [],
    profesional: { nombre: yo.nombre, titulo: VETERINARIO, tarjeta: yo.tarjeta_profesional, firma: firma?.toString('base64') },
  });
  return { contenido, alergiasNuevas: nuevas };
}

const exigirTarjeta = (yo) => {
  if (!yo.tarjeta_profesional?.trim()) {
    throw AppError.negocio('TARJETA_REQUERIDA', 'Tu ficha no tiene tarjeta profesional: pídele a la administración que la registre.');
  }
};
const firmaDe = async (db, idPersonal) => (await db.query('SELECT imagen FROM personal_firma WHERE id_personal = $1', [idPersonal])).rows[0]?.imagen;

// ── Lectura ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const COLUMNAS = `f.id_formula, f.consecutivo, f.id_cita, f.id_mascota, f.id_personal, f.emitida_en, f.anulada_en, f.motivo_anulacion,
  p.nombres || ' ' || p.apellidos AS profesional, p.estado AS profesional_estado, m.id_usuario AS dueno`;
const DESDE = 'FROM formula f JOIN personal p ON p.id_personal = f.id_personal JOIN mascota m ON m.id_mascota = f.id_mascota';

async function buscar(idFormula, db = { query }, extra = '') {
  const r = await db.query(`SELECT ${COLUMNAS}${extra} ${DESDE} WHERE f.id_formula = $1`, [idFormula]);
  if (r.rowCount === 0) throw AppError.noEncontrado(NO_ENCONTRADA);
  return r.rows[0];
}

/**
 * Quién lee una fórmula. 'completo': su dueño, quien la emitió y el veterinario con una cita confirmada de la mascota (misma regla
 * que la historia). 'resumen' (número, fecha, estado y profesional): la administración. Nadie más: 404, no se revela que existe.
 */
async function acceso(user, f, db) {
  if (user.rol === 'Administrador') return { nivel: 'resumen' };
  if (user.rol === 'Cliente') {
    if (f.dueno !== user.id) throw AppError.noEncontrado(NO_ENCONTRADA);
    return { nivel: 'completo' };
  }
  const yo = await fichaPersonal(user, db);
  if (yo.cargo !== VETERINARIO) throw AppError.noEncontrado(NO_ENCONTRADA);
  if (f.id_personal !== yo.id_personal) await accesoSalud(user, f.id_mascota, db);
  return { nivel: 'completo', idPersonal: yo.id_personal };
}

function presentar(user, f, { nivel, idPersonal }) {
  const vigente = !f.anulada_en;
  return {
    id_formula: f.id_formula,
    consecutivo: f.consecutivo,
    id_cita: f.id_cita,
    emitida_en: f.emitida_en,
    estado: vigente ? 'Vigente' : 'Anulada',
    profesional: f.profesional,
    puede_descargar: nivel === 'completo',
    // La anula quien la emitió; la administración, solo si esa persona está desactivada.
    puede_anular: vigente && (user.rol === 'Administrador' ? f.profesional_estado === 'Inactivo' : idPersonal === f.id_personal),
    ...(nivel === 'completo' ? { anulada_en: f.anulada_en, motivo_anulacion: f.motivo_anulacion } : {}),
  };
}

const registrarAcceso = (idFormula, idUsuario, accion) =>
  query('INSERT INTO formula_acceso (id_formula, id_usuario, accion) VALUES ($1, $2, $3)', [idFormula, idUsuario, accion]);

export async function detalle(user, idFormula) {
  const f = await buscar(idFormula, undefined, ', f.contenido');
  const a = await acceso(user, f);
  if (a.nivel !== 'completo') return presentar(user, f, a);
  await registrarAcceso(idFormula, user.id, 'consulta');
  return { ...presentar(user, f, a), contenido: f.contenido };
}

export async function descargar(user, idFormula) {
  const f = await buscar(idFormula);
  const a = await acceso(user, f);
  if (a.nivel !== 'completo') throw AppError.sinPermiso('La administración no ve el contenido de las fórmulas');
  const { rows: [guardada] } = await query('SELECT pdf, huella, contenido, firma FROM formula WHERE id_formula = $1', [idFormula]);
  if (huellaPdf(guardada.pdf) !== guardada.huella) throw new Error(`La fórmula ${idFormula} no coincide con su huella`);
  let { pdf } = guardada;
  if (f.anulada_en) {
    // El original no cambia: la copia anulada se arma al descargar, con lo que se emitió (también la firma de entonces).
    const c = guardada.contenido;
    pdf = await enTurno(() => generarFormulaPdf({
      ...c,
      profesional: { ...c.profesional, firma: guardada.firma.toString('base64') },
      anulacion: { anulada_en: f.anulada_en.toISOString(), motivo: f.motivo_anulacion },
    }));
  }
  await registrarAcceso(idFormula, user.id, 'descarga');
  return { pdf, nombre: `formula-${f.consecutivo}.pdf` };
}

export async function listarDeMascota(user, idMascota) {
  const mascota = (await query('SELECT id_usuario FROM mascota WHERE id_mascota = $1', [idMascota])).rows[0];
  if (!mascota || (user.rol === 'Cliente' && mascota.id_usuario !== user.id)) throw AppError.noEncontrado('Mascota no encontrada');
  let a = { nivel: user.rol === 'Administrador' ? 'resumen' : 'completo' };
  let soloMias = false;
  if (user.rol === 'Personal') {
    const yo = await fichaPersonal(user);
    if (yo.cargo !== VETERINARIO) throw AppError.noEncontrado('Mascota no encontrada');
    a = { ...a, idPersonal: yo.id_personal };
    try { await accesoSalud(user, idMascota); } catch (err) {
      if (err.status !== 404) throw err;
      soloMias = true; // sin cita vigente con la mascota, solo lo que él mismo emitió
    }
  }
  const { rows } = await query(
    `SELECT ${COLUMNAS} ${DESDE} WHERE f.id_mascota = $1${soloMias ? ' AND f.id_personal = $2' : ''} ORDER BY f.id_formula DESC`,
    soloMias ? [idMascota, a.idPersonal] : [idMascota]);
  if (soloMias && rows.length === 0) throw AppError.noEncontrado('Mascota no encontrada');
  return rows.map((f) => presentar(user, f, a));
}

// ── Peso de la visita ─
const pesoDeVisita = async (db, idCita) => (await db.query(
  'SELECT peso_kg::float AS kg FROM tratamiento WHERE id_cita = $1 AND peso_kg IS NOT NULL ORDER BY id_tratamiento DESC LIMIT 1', [idCita])).rows[0]?.kg ?? null;

/**
 * El peso de la fórmula queda en la visita (historial) y en la ficha. Si es el que la visita ya tenía, no se toca nada: la ficha puede
 * tener uno más reciente.
 */
async function guardarPeso(db, cita, kg) {
  if (await pesoDeVisita(db, cita.id_cita) === kg) return;
  await db.query(
    `UPDATE tratamiento SET peso_kg = $2
      WHERE id_cita = $1 AND (peso_kg IS NOT NULL OR id_tratamiento = (SELECT max(id_tratamiento) FROM tratamiento WHERE id_cita = $1))`,
    [cita.id_cita, kg]);
  await db.query('UPDATE mascota SET peso_kg = $1 WHERE id_mascota = $2', [kg, cita.id_mascota]);
}

// ── Atención, vista previa y emisión ─────────────────────────────────────────────────────────────────────────────────
/** Lo que el veterinario ve antes de empezar. Con la visita cancelada o fuera del plazo no hay acceso a la historia. */
export async function contextoAtencion(user, idCita) {
  const { cita, yo } = await citaPropia({ query }, user, idCita);
  const hoy = ahoraNegocio().fecha;
  if (!['Confirmada', 'Realizada'].includes(cita.estado) || cita.fecha < restarDias(hoy, DIAS_ACCESO_TRAS_VISITA)) {
    exigirDisponible(cita);
  }
  const [firma, vigente, registro, alergias, enfermedades, medicamentos, vacunas, anteriores] = await Promise.all([
    firmaDe({ query }, yo.id_personal),
    query(`SELECT ${COLUMNAS} ${DESDE} WHERE f.id_cita = $1 AND f.anulada_en IS NULL`, [idCita]),
    query('SELECT 1 FROM tratamiento WHERE id_cita = $1 LIMIT 1', [idCita]),
    alergiasDeFicha({ query }, cita.id_mascota),
    query(`SELECT descripcion FROM condicion_mascota WHERE id_mascota = $1 AND activa AND tipo = 'enfermedad' ORDER BY id_condicion`, [cita.id_mascota]),
    query(`SELECT nombre, dosis, frecuencia, desde, hasta, origen FROM medicamento_mascota
            WHERE id_mascota = $1 AND retirado_en IS NULL AND (hasta IS NULL OR hasta >= $2) ORDER BY id_medicamento DESC`, [cita.id_mascota, hoy]),
    query(`SELECT count(*)::int AS n FROM vacuna_registro
            WHERE id_mascota = $1 AND retirada_en IS NULL AND origen = 'cliente' AND verificada_en IS NULL`, [cita.id_mascota]),
    query(`SELECT id_formula, consecutivo, emitida_en, contenido->'medicamentos' AS medicamentos FROM formula
            WHERE id_mascota = $1 AND id_personal = $2 AND anulada_en IS NULL ORDER BY id_formula DESC LIMIT 5`, [cita.id_mascota, yo.id_personal]),
  ]);
  const motivo = noDisponible(cita, hoy);
  return {
    id_cita: cita.id_cita,
    id_mascota: cita.id_mascota,
    fecha_hoy: hoy,
    puede_formular: !motivo && vigente.rowCount === 0,
    motivo_no_disponible: motivo,
    tiene_firma: !!firma,
    tiene_tarjeta: !!yo.tarjeta_profesional?.trim(),
    formula_vigente: vigente.rowCount ? presentar(user, vigente.rows[0], { nivel: 'completo', idPersonal: yo.id_personal }) : null,
    tiene_registro: registro.rowCount > 0,
    peso_kg: cita.peso_kg == null ? null : Number(cita.peso_kg),
    peso_visita_kg: await pesoDeVisita({ query }, idCita),
    alergias,
    condiciones_medicas: cita.condiciones_medicas,
    enfermedades: enfermedades.rows.map((r) => r.descripcion),
    medicamentos: medicamentos.rows,
    vacunas_por_verificar: vacunas.rows[0].n,
    // Para repetir medicamentos: las suyas vigentes, sin la fecha de inicio.
    formulas_anteriores: anteriores.rows.map((f) => ({ ...f, medicamentos: f.medicamentos.map(({ inicio: _inicio, ...m }) => m) })),
  };
}

export async function vistaPrevia(user, idCita, datos) {
  const { cita, yo } = await citaPropia({ query }, user, idCita);
  exigirDisponible(cita);
  exigirTarjeta(yo);
  const emitidaEn = new Date().toISOString();
  const { contenido } = await armarContenido({ query }, {
    cita, yo, datos, emitidaEn, consecutivo: `F-${diaEnColombia(emitidaEn).slice(0, 4)}-000000`, firma: await firmaDe({ query }, yo.id_personal),
  });
  return enTurno(() => generarFormulaPdf(contenido, { borrador: true }));
}

async function siguienteConsecutivo(db, anio) {
  // La fila del año queda bloqueada hasta el COMMIT: dos a la vez no repiten número y una emisión fallida no deja huecos.
  const r = await db.query(
    `INSERT INTO formula_consecutivo (anio, ultimo) VALUES ($1, 1)
     ON CONFLICT (anio) DO UPDATE SET ultimo = formula_consecutivo.ultimo + 1 RETURNING ultimo`, [anio]);
  return `F-${anio}-${String(r.rows[0].ultimo).padStart(6, '0')}`;
}

/** Emite una fórmula. Repetir el mismo envío (igual `clave` e igual contenido) devuelve la ya emitida. */
export async function emitir(user, idCita, datos) {
  const { id, nueva } = await enTurno(() => withTransaction(async (db) => {
    const { cita, yo } = await citaPropia(db, user, idCita, { bloquear: true });
    const envio = createHash('sha256').update(JSON.stringify(datos)).digest('hex');
    const repetida = await db.query('SELECT id_formula, envio, anulada_en FROM formula WHERE id_cita = $1 AND clave = $2', [idCita, datos.clave]);
    if (repetida.rowCount) {
      const [previa] = repetida.rows;
      // Con la anterior anulada o el contenido cambiado, devolverla haría creer que lo nuevo quedó emitido.
      if (previa.anulada_en || previa.envio !== envio) {
        throw new AppError('ENVIO_YA_USADO', 409, 'Ese envío ya se usó. Revisa la fórmula de esta visita y vuelve a emitir.');
      }
      return { id: previa.id_formula, nueva: false };
    }
    exigirDisponible(cita);
    const vigente = await db.query('SELECT consecutivo FROM formula WHERE id_cita = $1 AND anulada_en IS NULL', [idCita]);
    if (vigente.rowCount) {
      throw new AppError('FORMULA_VIGENTE', 409, `Esta visita ya tiene la fórmula ${vigente.rows[0].consecutivo}. Anúlala para emitir otra.`);
    }
    exigirTarjeta(yo);
    const firma = await firmaDe(db, yo.id_personal);
    if (!firma) throw AppError.negocio('FIRMA_REQUERIDA', 'Carga tu firma antes de emitir la fórmula.');

    const emitidaEn = new Date().toISOString();
    const consecutivo = await siguienteConsecutivo(db, Number(diaEnColombia(emitidaEn).slice(0, 4)));
    const { contenido, alergiasNuevas } = await armarContenido(db, { cita, yo, datos, consecutivo, emitidaEn, firma });
    const pdf = await generarFormulaPdf(contenido);
    const { firma: _firma, ...profesional } = contenido.profesional; // la imagen va en su columna

    const { rows: [{ id_formula: idFormula }] } = await db.query(
      `INSERT INTO formula (consecutivo, id_cita, id_mascota, id_personal, clave, envio, contenido, firma, pdf, huella, emitida_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id_formula`,
      [consecutivo, idCita, cita.id_mascota, yo.id_personal, datos.clave, envio, JSON.stringify({ ...contenido, profesional }), firma, pdf,
        huellaPdf(pdf), emitidaEn]);

    for (const [i, m] of contenido.medicamentos.entries()) {
      const etapas = calcularEtapas(m.inicio, m.etapas, contenido.proximo_control ?? null);
      const { rows: [{ id_item: idItem }] } = await db.query(
        `INSERT INTO formula_item (id_formula, orden, nombre, nombre_comercial, forma, concentracion, via, cantidad, unidad, inicio, indicaciones, reemplazo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id_item`,
        [idFormula, i + 1, m.nombre, m.nombre_comercial, m.forma, m.concentracion, m.via, m.cantidad.valor, m.cantidad.unidad, m.inicio, m.indicaciones, m.reemplazo]);
      for (const [k, e] of m.etapas.entries()) {
        await db.query(
          `INSERT INTO formula_etapa (id_item, orden, dosis, frecuencia, duracion, dias, inicio, fin) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [idItem, k + 1, e.dosis, e.frecuencia, etapas[k].tipo, etapas[k].dias, etapas[k].inicio, etapas[k].fin]);
      }
      // Pasa a «qué toma ahora», con el texto que escribió el profesional.
      await db.query(
        `INSERT INTO medicamento_mascota (id_mascota, nombre, dosis, frecuencia, desde, hasta, origen, id_personal, id_formula, id_item)
         VALUES ($1,$2,$3,$4,$5,$6,'veterinario',$7,$8,$9)`,
        [cita.id_mascota, m.nombre, m.etapas[0].dosis, m.etapas[0].frecuencia, m.inicio, etapas.at(-1).fin, yo.id_personal, idFormula, idItem]);
    }
    for (const x of contenido.examenes_solicitados) {
      // Si ya se pidió al registrar la atención, pasa a la fórmula en vez de quedar dos veces.
      const yaPedido = await db.query(
        `UPDATE examen_solicitado SET id_formula = $3, nota = COALESCE($4, nota)
          WHERE id_cita = $1 AND nombre = $2 AND id_formula IS NULL AND estado = 'pendiente'`, [idCita, x.nombre, idFormula, x.nota]);
      if (!yaPedido.rowCount) {
        await db.query('INSERT INTO examen_solicitado (id_cita, id_mascota, id_formula, nombre, nota) VALUES ($1,$2,$3,$4,$5)',
          [idCita, cita.id_mascota, idFormula, x.nombre, x.nota]);
      }
    }
    for (const alergia of alergiasNuevas) {
      await db.query(
        `INSERT INTO condicion_mascota (id_mascota, tipo, descripcion, origen, id_personal) VALUES ($1,'alergia',$2,'veterinario',$3)`,
        [cita.id_mascota, alergia, yo.id_personal]);
    }
    if (datos.peso_kg != null) await guardarPeso(db, cita, datos.peso_kg);
    return { id: idFormula, nueva: true };
  }));
  const f = await buscar(id);
  return { nueva, formula: presentar(user, f, await acceso(user, f)) };
}

export async function anular(user, idFormula, motivo) {
  await withTransaction(async (db) => {
    await db.query('SELECT 1 FROM formula WHERE id_formula = $1 FOR UPDATE', [idFormula]);
    const f = await buscar(idFormula, db);
    if (user.rol === 'Administrador') {
      if (f.profesional_estado !== 'Inactivo') {
        throw AppError.sinPermiso('La anula quien la emitió. La administración solo puede hacerlo si esa persona está desactivada.');
      }
    } else if ((await acceso(user, f, db)).idPersonal !== f.id_personal) {
      throw AppError.sinPermiso('La anula el veterinario que la emitió');
    }
    if (f.anulada_en) throw new AppError('FORMULA_ANULADA', 409, 'Esta fórmula ya está anulada');
    await db.query('UPDATE formula SET anulada_en = now(), anulada_por = $2, motivo_anulacion = $3 WHERE id_formula = $1', [idFormula, user.id, motivo]);
    // Nada se borra: dejan de verse como vigentes.
    await db.query(
      `UPDATE medicamento_mascota SET retirado_en = now(), actualizado_en = now(), version = version + 1
        WHERE id_formula = $1 AND retirado_en IS NULL`, [idFormula]);
    await db.query(`UPDATE examen_solicitado SET estado = 'anulado' WHERE id_formula = $1 AND estado = 'pendiente'`, [idFormula]);
  });
  const f = await buscar(idFormula);
  return presentar(user, f, await acceso(user, f));
}

// ── Firma ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function miFirma(user) {
  const yo = await veterinario(user);
  const r = (await query('SELECT imagen, tipo, actualizada_en FROM personal_firma WHERE id_personal = $1', [yo.id_personal])).rows[0];
  return {
    tiene_firma: !!r,
    imagen: r ? `data:${r.tipo};base64,${r.imagen.toString('base64')}` : null,
    actualizada_en: r?.actualizada_en ?? null,
  };
}

export async function guardarFirma(user, base64) {
  const yo = await veterinario(user);
  const bytes = Buffer.from(base64.replace(/^data:image\/(png|jpeg);base64,/, ''), 'base64');
  let revisada;
  try {
    revisada = revisarFirma(bytes);
  } catch (err) {
    if (!(err instanceof FirmaInvalida)) throw err;
    throw AppError.validation(err.message, [{ campo: 'imagen', mensaje: err.message }]);
  }
  // Se guarda sin datos ocultos. Una foto girada conserva su EXIF para que el documento la enderece.
  await query(
    `INSERT INTO personal_firma (id_personal, imagen, tipo) VALUES ($1, $2, $3)
     ON CONFLICT (id_personal) DO UPDATE SET imagen = EXCLUDED.imagen, tipo = EXCLUDED.tipo, actualizada_en = now()`,
    [yo.id_personal, revisada.orientacion === 1 ? revisada.datos : bytes, revisada.tipo]);
  return miFirma(user);
}

export async function quitarFirma(user) {
  const yo = await veterinario(user);
  await query('DELETE FROM personal_firma WHERE id_personal = $1', [yo.id_personal]);
}

// ── «Descargar mis datos» ────────────────────────────────────────────────────────────────────────────────────────────
export async function paraMisDatos(idUsuario) {
  const [formulas, examenes] = await Promise.all([
    query(`SELECT f.consecutivo, f.emitida_en, f.anulada_en, f.motivo_anulacion, f.contenido
             FROM formula f JOIN mascota m ON m.id_mascota = f.id_mascota WHERE m.id_usuario = $1 ORDER BY f.id_formula`, [idUsuario]),
    query(`SELECT e.nombre, e.nota, e.estado, e.creado_en, m.nombre AS mascota
             FROM examen_solicitado e JOIN mascota m ON m.id_mascota = e.id_mascota WHERE m.id_usuario = $1 ORDER BY e.id_examen`, [idUsuario]),
  ]);
  return { formulas: formulas.rows, examenes_solicitados: examenes.rows };
}
