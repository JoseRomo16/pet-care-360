import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, fechaLarga } from '../../utils/tiempo.js';
import { exigir as exigirConsentimiento } from '../consentimientos/consentimientos.service.js';
import { accesoSalud } from './acceso.js';
import { textoDuracion } from '../formulas/formulas.etapas.js';
import { claveVacuna, vacunasAplicadas } from './vacunas.js';

/**
 * Tope de registros vigentes por mascota y tipo. Los retirados se conservan, así que también hay un tope total (5 veces el
 * vigente): crear y retirar en bucle no llena la base.
 */
export const TOPES = { vacunas: 60, medicamentos: 40, condiciones: 30 };
const FACTOR_TOTAL = 5;
/** Hasta cuándo se acepta un próximo refuerzo o el fin de un medicamento: más lejos es un error de digitación. */
const ANIOS_FUTURO = 5;

// Nombres de tabla y columna fijos en el código (nunca vienen de la solicitud).
const TIPOS = {
  vacunas: { tabla: 'vacuna_registro', pk: 'id_vacuna', actualizada: 'actualizada_en', retirada: 'retirada_en', campos: ['nombre', 'fecha', 'fecha_precision', 'proximo_refuerzo', 'veterinaria'] },
  medicamentos: { tabla: 'medicamento_mascota', pk: 'id_medicamento', actualizada: 'actualizado_en', retirada: 'retirado_en', campos: ['nombre', 'para_que', 'dosis', 'frecuencia', 'desde', 'hasta', 'indicado_por'] },
  condiciones: { tabla: 'condicion_mascota', pk: 'id_condicion', actualizada: 'actualizada_en', retirada: 'retirada_en', campos: ['tipo', 'descripcion'] },
};
const nombreCompleto = (alias) => `${alias}.nombres || ' ' || ${alias}.apellidos`;

/** Registros vigentes de un tipo, del último agregado al primero. */
async function vigentes(tipo, idMascota, db = { query }) {
  const t = TIPOS[tipo];
  const r = await db.query(
    `SELECT x.*, ${nombreCompleto('p')} AS registrada_por
            ${tipo === 'vacunas' ? `, ${nombreCompleto('v')} AS verificada_por` : ''}
       FROM ${t.tabla} x
       LEFT JOIN personal p ON p.id_personal = x.id_personal
       ${tipo === 'vacunas' ? 'LEFT JOIN personal v ON v.id_personal = x.verificada_por' : ''}
      WHERE x.id_mascota = $1 AND x.${t.retirada} IS NULL
      ORDER BY x.${t.pk} DESC`,
    [idMascota],
  );
  return r.rows;
}

export const vacunasInformadas = (idMascota) => vigentes('vacunas', idMascota);

/** ¿Es un registro que esta persona puede corregir o retirar? Cada quien, solo lo suyo; el cliente, mientras no esté verificado. */
function esSuyo(user, acceso, fila) {
  if (fila.id_formula) return false; // viene de una fórmula: no se edita; si está mal, se anula la fórmula
  if (user.rol === 'Cliente') return fila.origen === 'cliente';
  return acceso.idPersonal != null && fila.origen === 'veterinario' && fila.id_personal === acceso.idPersonal;
}

function presentar(user, acceso, tipo, fila) {
  const { pk, campos } = TIPOS[tipo];
  const verificada = tipo === 'vacunas' && fila.verificada_en != null;
  return {
    [pk]: fila[pk],
    ...Object.fromEntries(campos.map((c) => [c, fila[c]])),
    ...(tipo === 'medicamentos' ? { actual: !fila.hasta || fila.hasta >= ahoraNegocio().fecha } : {}),
    origen: fila.origen,
    registrada_por: fila.registrada_por,
    ...(tipo === 'vacunas' ? {
      verificada_por: fila.verificada_por, verificada_en: fila.verificada_en,
      puede_verificar: user.rol === 'Personal' && acceso.alcance === 'completo' && fila.origen === 'cliente' && !verificada,
    } : {}),
    puede_editar: esSuyo(user, acceso, fila) && !verificada,
    version: fila.version,
  };
}

/**
 * Lo que viene de una fórmula, con sus etapas: la dosis que se muestra es la de la etapa de HOY (o la primera, si aún no empieza).
 * Es contenido clínico de la fórmula: la administración no lo recibe.
 */
async function medicamentosConEtapas(user, acceso, filas) {
  const visibles = filas.filter((f) => !f.id_formula || user.rol !== 'Administrador');
  const items = visibles.filter((f) => f.id_item).map((f) => f.id_item);
  const etapas = items.length
    ? (await query(
      `SELECT e.id_item, e.dosis, e.frecuencia, e.duracion, e.dias, e.inicio, e.fin, f.consecutivo, (f.emitida_en AT TIME ZONE 'America/Bogota')::date AS emision
         FROM formula_etapa e JOIN formula_item i ON i.id_item = e.id_item JOIN formula f ON f.id_formula = i.id_formula
        WHERE e.id_item = ANY($1) ORDER BY e.id_item, e.orden`, [items])).rows
    : [];
  const hoy = ahoraNegocio().fecha;
  return visibles.map((fila) => {
    const base = presentar(user, acceso, 'medicamentos', fila);
    const suyas = etapas.filter((e) => e.id_item === fila.id_item);
    if (!suyas.length) return { ...base, formula: null, etapas: [] };
    const actual = suyas.findLast((e) => String(e.inicio) <= hoy) ?? suyas[0];
    return {
      ...base,
      dosis: actual.dosis,
      frecuencia: actual.frecuencia,
      formula: { id_formula: fila.id_formula, consecutivo: suyas[0].consecutivo },
      etapas: suyas.map((e) => ({
        dosis: e.dosis, frecuencia: e.frecuencia,
        duracion: textoDuracion({ tipo: e.duracion, dias: e.dias, inicio: String(e.inicio), fin: e.fin && String(e.fin) }, String(e.emision)),
      })),
    };
  });
}

/** Exámenes que pidió un veterinario y siguen pendientes (los resultados se suben en H3). La administración no los recibe. */
async function examenesPendientes(user, idMascota) {
  if (user.rol === 'Administrador') return [];
  return (await query(
    `SELECT id_examen, nombre, nota, estado, creado_en FROM examen_solicitado
      WHERE id_mascota = $1 AND estado = 'pendiente' ORDER BY id_examen DESC`, [idMascota])).rows;
}

/** Todo lo vigente de la mascota. Con alcance 'cuidados', solo alergias y condiciones: lo demás viaja vacío. */
export async function listar(user, idMascota) {
  const acceso = await accesoSalud(user, idMascota);
  const completo = acceso.alcance === 'completo';
  const [condiciones, medicamentos, vacunas] = await Promise.all([
    vigentes('condiciones', idMascota),
    completo ? vigentes('medicamentos', idMascota) : [],
    completo ? vigentes('vacunas', idMascota) : [],
  ]);
  const ver = (tipo) => (f) => presentar(user, acceso, tipo, f);
  return {
    alcance: acceso.alcance,
    condiciones: condiciones.map(ver('condiciones')),
    medicamentos: await medicamentosConEtapas(user, acceso, medicamentos),
    vacunas: vacunas.map(ver('vacunas')),
    examenes: completo ? await examenesPendientes(user, idMascota) : [],
  };
}

// ── Escritura ───────────────────────────────────────────────────────────────
/** Quien escribe: el dueño o un médico veterinario con acceso. Los demás cargos leen los cuidados, pero no registran. */
async function exigirEscritura(user, idMascota, db) {
  const acceso = await accesoSalud(user, idMascota, db);
  if (user.rol === 'Personal' && acceso.alcance !== 'completo') {
    throw AppError.sinPermiso('Solo un médico veterinario puede registrar o verificar datos de salud');
  }
  return acceso;
}

const fallo = (campo, etiqueta, mensaje) => ({ campo, etiqueta, mensaje });
const futuroMaximo = (hoy) => `${Number(hoy.slice(0, 4)) + ANIOS_FUTURO}${hoy.slice(4) === '-02-29' ? '-02-28' : hoy.slice(4)}`;

/** Reglas de fechas de una vacuna (compara contra hoy en Colombia y contra el nacimiento). Normaliza 'mes' al día 1. */
function revisarVacuna(d, mascota, hoy) {
  const errores = [];
  const dato = { ...d, proximo_refuerzo: d.proximo_refuerzo ?? null };
  const ETIQUETA = 'Fecha de aplicación';
  if (d.fecha_precision === 'desconocida') dato.fecha = null;
  else if (!d.fecha) errores.push(fallo('fecha', ETIQUETA, 'Escribe la fecha o elige «No recuerdo»'));
  else if (d.fecha_precision === 'exacta' && d.fecha.length !== 10) errores.push(fallo('fecha', ETIQUETA, 'Escribe el día, o elige «Solo mes y año»'));
  else {
    // Con solo el mes se compara el mes: una vacuna «de marzo» puede ser de antes o después del día 10 de marzo.
    const mes = d.fecha_precision === 'mes';
    const largo = mes ? 7 : 10;
    dato.fecha = mes ? `${d.fecha.slice(0, 7)}-01` : d.fecha;
    if (dato.fecha.slice(0, largo) > hoy.slice(0, largo)) errores.push(fallo('fecha', ETIQUETA, 'La fecha de aplicación no puede ser futura'));
    if (mascota.fecha_nacimiento && dato.fecha.slice(0, largo) < mascota.fecha_nacimiento.slice(0, largo)) {
      errores.push(fallo('fecha', ETIQUETA, `Es anterior al nacimiento de ${mascota.nombre} (${fechaLarga(mascota.fecha_nacimiento)})`));
    }
    if (dato.proximo_refuerzo && dato.proximo_refuerzo <= dato.fecha) {
      errores.push(fallo('proximo_refuerzo', 'Próximo refuerzo', 'El refuerzo debe ser después de la aplicación'));
    }
  }
  if (dato.proximo_refuerzo && dato.proximo_refuerzo > futuroMaximo(hoy)) {
    errores.push(fallo('proximo_refuerzo', 'Próximo refuerzo', `Revisa el año: el refuerzo está a más de ${ANIOS_FUTURO} años`));
  }
  return { dato, errores };
}

function revisarMedicamento(d, mascota, hoy) {
  const errores = [];
  if (d.desde && d.desde > hoy) errores.push(fallo('desde', 'Desde cuándo', 'La fecha de inicio no puede ser futura'));
  if (d.desde && mascota.fecha_nacimiento && d.desde < mascota.fecha_nacimiento) {
    errores.push(fallo('desde', 'Desde cuándo', `Es anterior al nacimiento de ${mascota.nombre} (${fechaLarga(mascota.fecha_nacimiento)})`));
  }
  if (d.desde && d.hasta && d.hasta < d.desde) errores.push(fallo('hasta', 'Fecha de fin', 'La fecha de fin no puede ser anterior al inicio'));
  if (d.hasta && d.hasta > futuroMaximo(hoy)) errores.push(fallo('hasta', 'Fecha de fin', `Revisa el año: la fecha está a más de ${ANIOS_FUTURO} años`));
  return { dato: d, errores };
}

const mismoTexto = (a, b) => claveVacuna(a) === claveVacuna(b);

/** Evita el mismo dato dos veces (doble toque, o algo que ya aplicó PetCare). `idPropio`: el que se está corrigiendo. */
async function exigirSinRepetir(db, tipo, idMascota, d, idPropio, hoy) {
  const otros = (await vigentes(tipo, idMascota, db)).filter((f) => f[TIPOS[tipo].pk] !== idPropio);
  let repetido;
  if (tipo === 'vacunas') {
    repetido = otros.some((v) => mismoTexto(v.nombre, d.nombre) && v.fecha === d.fecha && v.fecha_precision === d.fecha_precision);
    if (!repetido && d.fecha) {
      const largo = d.fecha_precision === 'mes' ? 7 : 10;
      const aplicadas = vacunasAplicadas((await db.query(
        `SELECT t.id_tratamiento, c.fecha, s.nombre AS servicio, t.tipo_tratamiento, t.medicamentos, t.proximo_control
           FROM tratamiento t JOIN cita c ON c.id_cita = t.id_cita JOIN servicio s ON s.id_servicio = c.id_servicio
          WHERE c.id_mascota = $1`, [idMascota])).rows);
      repetido = aplicadas.some((v) => mismoTexto(v.nombre, d.nombre) && v.aplicada.slice(0, largo) === d.fecha.slice(0, largo));
    }
  } else if (tipo === 'medicamentos') {
    const actual = (m) => !m.hasta || m.hasta >= hoy;
    repetido = otros.some((m) => mismoTexto(m.nombre, d.nombre)
      && ((actual(m) && actual(d)) || (m.desde === (d.desde ?? null) && m.hasta === (d.hasta ?? null))));
  } else {
    repetido = otros.some((c) => c.tipo === d.tipo && mismoTexto(c.descripcion, d.descripcion));
  }
  if (repetido) {
    throw new AppError('YA_REGISTRADO', 409, {
      vacunas: 'Esa vacuna ya está en el historial con esa fecha',
      medicamentos: 'Ese medicamento ya está en la lista',
      condiciones: 'Ese dato ya está registrado',
    }[tipo]);
  }
}

/** Bloquea la mascota: dos altas a la vez se ordenan, así ni el tope ni los repetidos se saltan por una carrera. */
async function bloquearMascota(db, idMascota) {
  const r = await db.query('SELECT nombre, fecha_nacimiento, estado FROM mascota WHERE id_mascota = $1 FOR NO KEY UPDATE', [idMascota]);
  return r.rows[0];
}

async function preparar(db, tipo, mascota, idMascota, datos, idPropio) {
  const hoy = ahoraNegocio().fecha;
  const revisar = { vacunas: revisarVacuna, medicamentos: revisarMedicamento }[tipo];
  const { dato, errores } = revisar ? revisar(datos, mascota, hoy) : { dato: datos, errores: [] };
  if (errores.length) throw AppError.validation('Revisa los datos ingresados', errores);
  await exigirSinRepetir(db, tipo, idMascota, dato, idPropio, hoy);
  return dato;
}

/** El registro ya presentado, tal como lo ve quien lo pidió. */
async function leer(user, acceso, tipo, idMascota, idRegistro, db) {
  const fila = (await vigentes(tipo, idMascota, db)).find((f) => f[TIPOS[tipo].pk] === idRegistro);
  return presentar(user, acceso, tipo, fila);
}

async function exigirAutorizacion(user) {
  if (user.rol !== 'Cliente') return;
  await exigirConsentimiento(user.id, 'datos_mascota',
    'Para guardar datos de salud, autoriza su tratamiento en «Perfil», en «Mis autorizaciones».');
}

export async function crear(user, idMascota, tipo, datos) {
  await accesoSalud(user, idMascota); // ajena → 404 antes que cualquier otro motivo
  await exigirAutorizacion(user);
  return withTransaction(async (db) => {
    const acceso = await exigirEscritura(user, idMascota, db);
    const mascota = await bloquearMascota(db, idMascota);
    if (mascota.estado !== 'Activa') throw AppError.negocio('MASCOTA_INACTIVA', `${mascota.nombre} está dada de baja: no se pueden agregar datos nuevos`);
    const { tabla, pk, retirada, campos } = TIPOS[tipo];
    const n = (await db.query(
      // Lo que viene de una fórmula no gasta el tope: nadie puede retirarlo.
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE ${retirada} IS NULL)::int AS vigentes FROM ${tabla} WHERE id_mascota = $1
        ${tipo === 'medicamentos' ? 'AND id_formula IS NULL' : ''}`,
      [idMascota])).rows[0];
    if (n.vigentes >= TOPES[tipo] || n.total >= TOPES[tipo] * FACTOR_TOTAL) {
      throw AppError.negocio('LIMITE_REGISTROS', 'Llegaste al máximo de registros de este tipo. Escríbenos por «Necesito ayuda» si necesitas agregar más.');
    }
    const dato = await preparar(db, tipo, mascota, idMascota, datos, null);
    const origen = user.rol === 'Cliente' ? 'cliente' : 'veterinario';
    const r = await db.query(
      `INSERT INTO ${tabla} (id_mascota, origen, id_personal, ${campos.join(', ')})
       VALUES ($1, $2, $3, ${campos.map((_, i) => `$${i + 4}`).join(', ')}) RETURNING ${pk} AS id`,
      [idMascota, origen, acceso.idPersonal, ...campos.map((c) => dato[c] ?? null)],
    );
    return leer(user, acceso, tipo, idMascota, r.rows[0].id, db);
  });
}

const cambio = () => new AppError('REGISTRO_CAMBIO', 409, 'Este registro cambió mientras lo revisabas. Mira los datos de nuevo antes de continuar.');

/** Bloquea el registro vigente. Verificar, corregir y retirar pasan por aquí: se hacen de a uno y cada uno ve lo que dejó el anterior. */
async function bloquearRegistro(db, tipo, idMascota, idRegistro) {
  const { tabla, pk, retirada } = TIPOS[tipo];
  const r = await db.query(
    `SELECT * FROM ${tabla} WHERE ${pk} = $1 AND id_mascota = $2 AND ${retirada} IS NULL FOR UPDATE`, [idRegistro, idMascota]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Registro no encontrado');
  return r.rows[0];
}

function exigirModificable(user, acceso, fila) {
  if (!esSuyo(user, acceso, fila)) {
    throw AppError.sinPermiso(user.rol === 'Cliente'
      ? 'Este dato lo registró un veterinario: solo esa persona puede cambiarlo'
      : 'Solo puedes cambiar lo que registraste tú');
  }
  if (fila.verificada_en) {
    throw new AppError('REGISTRO_VERIFICADO', 409, 'Un veterinario ya verificó este dato, así que no se puede cambiar ni retirar');
  }
}

export async function corregir(user, idMascota, tipo, idRegistro, { version, ...cambios }) {
  await accesoSalud(user, idMascota);
  await exigirAutorizacion(user);
  return withTransaction(async (db) => {
    const acceso = await exigirEscritura(user, idMascota, db);
    const mascota = await bloquearMascota(db, idMascota);
    const fila = await bloquearRegistro(db, tipo, idMascota, idRegistro);
    exigirModificable(user, acceso, fila);
    if (fila.version !== version) throw cambio();
    const { tabla, pk, actualizada, campos } = TIPOS[tipo];
    // Cambiar la precisión sin decir la fecha convertiría «marzo» en «1 de marzo»: hay que escribirla de nuevo.
    if (cambios.fecha_precision && cambios.fecha_precision !== fila.fecha_precision && cambios.fecha === undefined) cambios.fecha = null;
    const dato = await preparar(db, tipo, mascota, idMascota,
      { ...Object.fromEntries(campos.map((c) => [c, fila[c]])), ...cambios }, idRegistro);
    await db.query(
      `UPDATE ${tabla} SET ${campos.map((c, i) => `${c} = $${i + 2}`).join(', ')}, version = version + 1, ${actualizada} = now()
        WHERE ${pk} = $1`,
      [idRegistro, ...campos.map((c) => dato[c] ?? null)],
    );
    return leer(user, acceso, tipo, idMascota, idRegistro, db);
  });
}

/** Retiro lógico: deja de mostrarse y de contar, pero la fila se conserva. No exige la autorización: quitar un dato siempre se puede. */
export async function retirar(user, idMascota, tipo, idRegistro) {
  await withTransaction(async (db) => {
    const acceso = await exigirEscritura(user, idMascota, db);
    const fila = await bloquearRegistro(db, tipo, idMascota, idRegistro);
    exigirModificable(user, acceso, fila);
    const { tabla, pk, actualizada, retirada } = TIPOS[tipo];
    await db.query(
      `UPDATE ${tabla} SET ${retirada} = now(), ${actualizada} = now(), version = version + 1
              ${tipo === 'condiciones' ? ', activa = FALSE' : ''} WHERE ${pk} = $1`,
      [idRegistro]);
  });
}

/**
 * El veterinario da fe de una vacuna informada por el propietario (vio el carné). Exige la `version` que tenía en pantalla: si el
 * propietario la corrigió un instante antes, no se verifica algo que no vio.
 */
export async function verificarVacuna(user, idMascota, idRegistro, { version }) {
  return withTransaction(async (db) => {
    const acceso = await exigirEscritura(user, idMascota, db);
    const fila = await bloquearRegistro(db, 'vacunas', idMascota, idRegistro);
    if (fila.origen !== 'cliente') throw AppError.negocio('NO_REQUIERE_VERIFICACION', 'Esta vacuna la agregó un veterinario: no necesita verificación');
    if (fila.verificada_en) throw new AppError('REGISTRO_VERIFICADO', 409, 'Esta vacuna ya está verificada');
    if (fila.version !== version) throw cambio();
    await db.query(
      `UPDATE vacuna_registro SET verificada_por = $2, verificada_en = now(), actualizada_en = now(), version = version + 1
        WHERE id_vacuna = $1`, [idRegistro, acceso.idPersonal]);
    return leer(user, acceso, 'vacunas', idMascota, idRegistro, db);
  });
}

/** Todo lo registrado sobre las mascotas de una persona, también lo retirado («Descargar mis datos»). */
export async function paraMisDatos(idUsuario) {
  const filas = async (tipo) => {
    const { tabla, pk } = TIPOS[tipo];
    return (await query(
      `SELECT x.*, ${nombreCompleto('p')} AS registrada_por${tipo === 'vacunas' ? `, ${nombreCompleto('v')} AS verificada_por_nombre` : ''}
         FROM ${tabla} x JOIN mascota m ON m.id_mascota = x.id_mascota
         LEFT JOIN personal p ON p.id_personal = x.id_personal
         ${tipo === 'vacunas' ? 'LEFT JOIN personal v ON v.id_personal = x.verificada_por' : ''}
        WHERE m.id_usuario = $1 ORDER BY x.${pk}`, [idUsuario])).rows;
  };
  return {
    vacunas_informadas: await filas('vacunas'),
    medicamentos_mascota: await filas('medicamentos'),
    condiciones_mascota: await filas('condiciones'),
  };
}
