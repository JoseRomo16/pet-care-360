import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, aMinutos, aHHMM } from '../../utils/tiempo.js';
import { exigirDiaAtendible, motivoSinAtencion } from '../../utils/festivos.js';
import * as avisos from '../notificaciones/notificaciones.service.js';

// Jornada de atención a domicilio (spec 07): 08:00–18:00 en pasos de 30 min.
const JORNADA_INICIO = 8 * 60;
const JORNADA_FIN = 18 * 60;
const PASO_MIN = 30;
const ESTADOS_LIBERAN = "('Cancelada','No atendida')";
// Una cita no se reprograma cuando faltan menos de estos minutos para su inicio (env: CITA_REPROGRAMAR_ANTELACION_MIN).
export const ANTELACION_REPROGRAMAR_MIN = env.citaReprogramarAntelacionMin;

/** Rechaza fechas pasadas y, para hoy, horas ya iniciadas (zona del negocio). */
function exigirFechaFutura(fecha, horaInicio) {
  const ahora = ahoraNegocio();
  if (fecha < ahora.fecha || (fecha === ahora.fecha && horaInicio && aMinutos(horaInicio) <= ahora.minutos)) {
    throw AppError.negocio('FECHA_INVALIDA', 'La fecha y hora deben ser posteriores al momento actual');
  }
}

const CITA_COLS = 'id_cita, id_mascota, id_servicio, id_personal, id_suscripcion, id_ruta, fecha, hora_inicio, hora_fin, direccion_atencion, orden_en_ruta, estado, observaciones, fecha_creacion, en_camino_desde, llegada_estimada';

// Prefija cada columna con un alias de tabla (para JOINs sin ambigüedad).
const qualify = (cols, alias) => cols.split(',').map((c) => `${alias}.${c.trim()}`).join(', ');

// Transiciones permitidas por rol. Personal (en sus citas) y Administrador operan igual.
const TRANSICIONES_OPERATIVAS = {
  Programada: ['Confirmada', 'Cancelada'],
  Confirmada: ['Realizada', 'No atendida', 'Cancelada'],
};
const TRANSICIONES = {
  Cliente: { Programada: ['Cancelada'], Confirmada: ['Cancelada'] },
  Personal: TRANSICIONES_OPERATIVAS,
  Administrador: TRANSICIONES_OPERATIVAS,
};

/**
 * Resuelve el id_personal de un usuario con rol Personal (no viaja en el JWT).
 * Sin ficha de PERSONAL enlazada → 403.
 */
/**
 * Cargo que exige un servicio: los que requieren veterinario, un médico veterinario; los de
 * categoría Estética (baño, peluquería…), un estilista; el resto lo atiende cualquiera.
 */
export function cargoRequerido(servicio) {
  if (servicio.requiere_veterinario) return 'Médico veterinario';
  if (servicio.categoria === 'Estética') return 'Estilista';
  return null;
}

async function idPersonalDe(user) {
  const r = await query('SELECT id_personal FROM personal WHERE id_usuario = $1', [user.id]);
  if (r.rowCount === 0) throw AppError.sinPermiso('El usuario no está enlazado a una ficha de personal');
  return r.rows[0].id_personal;
}

function sumarMinutos(hhmm, min) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + min;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Programa una cita para una mascota del cliente autenticado. */
export async function programar(idUsuario, data) {
  const m = await query(
    `SELECT u.direccion FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE m.id_mascota = $1 AND m.id_usuario = $2 AND m.estado = 'Activa'`,
    [data.id_mascota, idUsuario],
  );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  const direccionUsuario = m.rows[0].direccion;
  exigirFechaFutura(data.fecha, data.hora_inicio);
  exigirDiaAtendible(data.fecha);

  const s = await query(
    `SELECT duracion_min, requiere_veterinario, categoria, estado FROM servicio WHERE id_servicio = $1`,
    [data.id_servicio],
  );
  if (s.rowCount === 0) throw AppError.noEncontrado('Servicio no encontrado');
  const servicio = s.rows[0];
  if (servicio.estado !== 'Activo') throw AppError.negocio('SERVICIO_INACTIVO', 'El servicio no está disponible');

  const per = await query(`SELECT cargo, estado FROM personal WHERE id_personal = $1`, [data.id_personal]);
  if (per.rowCount === 0) throw AppError.noEncontrado('Personal no encontrado');
  const personal = per.rows[0];
  if (personal.estado !== 'Disponible') {
    throw AppError.negocio('PERSONAL_NO_DISPONIBLE', 'El profesional no está disponible');
  }
  const cargo = cargoRequerido(servicio);
  if (cargo === 'Médico veterinario' && personal.cargo !== cargo) {
    throw AppError.negocio('REQUIERE_VETERINARIO', 'Este servicio debe ser atendido por un médico veterinario');
  }
  if (cargo === 'Estilista' && personal.cargo !== cargo) {
    throw AppError.negocio('REQUIERE_ESTILISTA', 'Este servicio debe ser atendido por un estilista');
  }

  // Suscripción opcional: debe ser de la misma mascota y estar activa.
  if (data.id_suscripcion != null) {
    const sus = await query(
      `SELECT 1 FROM suscripcion WHERE id_suscripcion = $1 AND id_mascota = $2 AND estado = 'Activa'`,
      [data.id_suscripcion, data.id_mascota],
    );
    if (sus.rowCount === 0) throw AppError.negocio('SUSCRIPCION_INVALIDA', 'La suscripción no es válida para esta mascota');
  }

  const horaFin = data.hora_fin ?? sumarMinutos(data.hora_inicio, servicio.duracion_min);

  // Solapamiento + inserción bajo el mismo bloqueo de agenda que `reprogramar`: dos peticiones
  // simultáneas no pueden tomar el mismo horario.
  const fila = await withTransaction(async (client) => {
    await bloquearAgendaDelDia(client, data.fecha);
    const overlap = await client.query(
      `SELECT 1 FROM cita
        WHERE id_personal = $1 AND fecha = $2 AND estado NOT IN ('Cancelada','No atendida')
          AND hora_inicio < $4::time AND hora_fin > $3::time`,
      [data.id_personal, data.fecha, data.hora_inicio, horaFin],
    );
    if (overlap.rowCount > 0) throw AppError.negocio('CITA_SOLAPADA', 'El personal ya tiene una cita en ese horario');
    const r = await client.query(
      `INSERT INTO cita
         (id_mascota, id_servicio, id_personal, id_suscripcion, fecha, hora_inicio, hora_fin,
          direccion_atencion, observaciones, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Programada')
       RETURNING ${CITA_COLS}`,
      [data.id_mascota, data.id_servicio, data.id_personal, data.id_suscripcion ?? null,
       data.fecha, data.hora_inicio, horaFin,
       data.direccion_atencion ?? direccionUsuario, data.observaciones ?? null],
    );
    return r.rows[0];
  });
  await avisos.citaProgramada(fila.id_cita); // nunca lanza: el correo no rompe el agendamiento
  return fila;
}

/** Bloquea (hasta el fin de la transacción) la agenda de una fecha: serializa quienes toman horarios ese día. */
const bloquearAgendaDelDia = (client, fecha) =>
  client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`agenda:${fecha}`]);

/** La hora debe caer en la cuadrícula de la jornada (08:00–18:00, pasos de 30 min) y terminar antes del cierre. */
function exigirDentroDeJornada(horaInicio, duracionMin) {
  const ini = aMinutos(horaInicio);
  if (ini < JORNADA_INICIO || ini % PASO_MIN !== 0 || ini + duracionMin > JORNADA_FIN) {
    throw AppError.negocio('HORARIO_FUERA_DE_JORNADA',
      `El horario debe estar entre las 8:00 a. m. y las 6:00 p. m., en pasos de ${PASO_MIN} minutos, y terminar antes del cierre`);
  }
}

/** Minutos que faltan para el inicio de una cita (fecha 'YYYY-MM-DD' + hora), en la zona del negocio. */
function minutosHastaInicio(fecha, horaInicio) {
  const ahora = ahoraNegocio();
  const dias = (Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${ahora.fecha}T00:00:00Z`)) / 86400000;
  return dias * 1440 + aMinutos(horaInicio) - ahora.minutos;
}

/**
 * Elige al profesional para un horario: el actual si sigue libre; si no, el elegible libre con
 * menos citas ese día (empate: menor id_personal), igual que `disponibilidad`. null si no hay.
 */
async function profesionalParaHorario(client, { servicio, fecha, ini, fin, idCita, idPersonalActual }) {
  const elegibles = (await client.query(
    `SELECT id_personal FROM personal
      WHERE estado = 'Disponible' AND ($1::text IS NULL OR cargo = $1) ORDER BY id_personal`,
    [cargoRequerido(servicio)],
  )).rows.map((p) => p.id_personal);
  const ocupadas = (await client.query(
    `SELECT id_personal, hora_inicio, hora_fin FROM cita
      WHERE fecha = $1 AND id_cita <> $2 AND estado NOT IN ${ESTADOS_LIBERAN}`,
    [fecha, idCita],
  )).rows.map((c) => ({ ...c, ini: aMinutos(c.hora_inicio), fin: aMinutos(c.hora_fin) }));
  const libres = elegibles.filter((id) => !ocupadas.some((c) => c.id_personal === id && c.ini < fin && c.fin > ini));
  if (libres.length === 0) return null;
  if (libres.includes(idPersonalActual)) return idPersonalActual;
  const carga = (id) => ocupadas.filter((c) => c.id_personal === id).length;
  return libres.reduce((a, b) => (carga(b) < carga(a) ? b : a));
}

/**
 * Reprograma una cita Programada o Confirmada a otra fecha/hora (Cliente dueño o Administrador).
 * Conserva servicio y mascota; el profesional se conserva si está libre en el nuevo horario y,
 * si no, se reasigna con el criterio de `disponibilidad`. Una cita Confirmada vuelve a Programada
 * para que se reconfirme. Nota: no se valida (ni aquí ni en `programar`) que la misma mascota
 * tenga dos citas simultáneas.
 */
export async function reprogramar(user, idCita, { fecha, hora }) {
  const cita = await obtener(user, idCita); // valida acceso: un cliente ajeno recibe 404
  if (!['Programada', 'Confirmada'].includes(cita.estado)) {
    throw AppError.negocio('CITA_NO_REPROGRAMABLE', `Una cita ${cita.estado.toLowerCase()} no se puede reprogramar`);
  }
  const fechaActual = String(cita.fecha).slice(0, 10);
  const horaActual = String(cita.hora_inicio).slice(0, 5);
  if (minutosHastaInicio(fechaActual, horaActual) < ANTELACION_REPROGRAMAR_MIN) {
    throw AppError.negocio('REPROGRAMACION_TARDIA',
      `Una cita solo se reprograma con al menos ${ANTELACION_REPROGRAMAR_MIN / 60} horas de anticipación`);
  }
  exigirFechaFutura(fecha, hora);
  exigirDiaAtendible(fecha);
  if (fecha === fechaActual && hora === horaActual) {
    throw AppError.negocio('HORARIO_SIN_CAMBIOS', 'Elige un horario distinto al actual');
  }

  const s = await query('SELECT duracion_min, requiere_veterinario, categoria, estado FROM servicio WHERE id_servicio = $1',
    [cita.id_servicio]);
  const servicio = s.rows[0];
  if (servicio.estado !== 'Activo') throw AppError.negocio('SERVICIO_INACTIVO', 'El servicio no está disponible');
  exigirDentroDeJornada(hora, servicio.duracion_min);
  const horaFin = sumarMinutos(hora, servicio.duracion_min);

  const nueva = await withTransaction(async (client) => {
    await bloquearAgendaDelDia(client, fecha);
    // Relee la cita bloqueándola: otra petición pudo cancelarla o moverla mientras tanto.
    const vigente = (await client.query(
      'SELECT estado, fecha, hora_inicio, id_personal FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];
    if (!['Programada', 'Confirmada'].includes(vigente.estado)) {
      throw AppError.negocio('CITA_NO_REPROGRAMABLE', `Una cita ${vigente.estado.toLowerCase()} no se puede reprogramar`);
    }
    const idPersonal = await profesionalParaHorario(client, {
      servicio, fecha, ini: aMinutos(hora), fin: aMinutos(horaFin), idCita, idPersonalActual: vigente.id_personal,
    });
    if (idPersonal == null) {
      throw AppError.negocio('HORARIO_NO_DISPONIBLE', 'Ese horario ya no está disponible. Elige otro');
    }
    // "En camino" y los avisos de la fecha anterior dejan de valer: los recordatorios y el aviso
    // "en camino" del nuevo horario deben poder enviarse de nuevo.
    await client.query(
      `DELETE FROM notificacion_enviada WHERE id_entidad = $1
        AND tipo IN ('cita_recordatorio_24h','cita_recordatorio_2h','cita_en_camino','cita_en_camino_personal',
                     'cita_reprogramada','cita_reprogramada_personal','cita_reprogramada_liberada')`,
      [idCita],
    );
    const r = await client.query(
      `UPDATE cita SET fecha = $2, hora_inicio = $3, hora_fin = $4, id_personal = $5, estado = 'Programada',
              en_camino_desde = NULL, llegada_estimada = NULL
        WHERE id_cita = $1 RETURNING ${CITA_COLS}`,
      [idCita, fecha, hora, horaFin, idPersonal],
    );
    return { fila: r.rows[0], personalAnterior: vigente.id_personal === idPersonal ? null : vigente.id_personal };
  });

  await avisos.citaReprogramada(idCita, user.rol, {
    fecha: fechaActual, hora: horaActual, idPersonalAnterior: nueva.personalAnterior,
  }); // nunca lanza
  return nueva.fila;
}

/** Lista según rol: Cliente ve las suyas; Personal, su agenda; Administrador, todas. */
export async function listar(user, filtros = {}) {
  const cond = [];
  const params = [];
  let i = 1;

  if (user.rol === 'Cliente') {
    cond.push(`m.id_usuario = $${i++}`);
    params.push(user.id);
  } else if (user.rol === 'Personal') {
    // Agenda propia: se fuerza su id_personal y se descarta cualquier otro filtro.
    cond.push(`c.id_personal = $${i++}`);
    params.push(await idPersonalDe(user));
    filtros = { ...filtros, id_personal: undefined };
  }
  if (filtros.estado) { cond.push(`c.estado = $${i++}`); params.push(filtros.estado); }
  if (filtros.fecha) { cond.push(`c.fecha = $${i++}`); params.push(filtros.fecha); }
  if (filtros.id_personal) { cond.push(`c.id_personal = $${i++}`); params.push(filtros.id_personal); }
  if (filtros.id_mascota) { cond.push(`c.id_mascota = $${i++}`); params.push(filtros.id_mascota); }

  const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
  const r = await query(
    `SELECT ${qualify(CITA_COLS, 'c')}, m.nombre AS mascota, m.especie, s.nombre AS servicio,
            p.nombres || ' ' || p.apellidos AS personal
       FROM cita c
       JOIN mascota m  ON m.id_mascota = c.id_mascota
       JOIN servicio s ON s.id_servicio = c.id_servicio
       JOIN personal p ON p.id_personal = c.id_personal
       ${where}
      ORDER BY c.fecha DESC, c.hora_inicio`,
    params,
  );
  return r.rows;
}

/** Trae una cita verificando acceso (Cliente dueño, Personal asignado o Administrador). */
export async function obtener(user, idCita) {
  const r = await query(
    `SELECT c.*, m.id_usuario AS dueno,
            m.nombre AS m_nombre, m.especie AS m_especie, m.raza AS m_raza,
            s.nombre AS s_nombre, s.duracion_min AS s_duracion, s.categoria AS s_categoria,
            p.nombres || ' ' || p.apellidos AS p_nombre, p.cargo AS p_cargo,
            u.nombres AS u_nombres, u.apellidos AS u_apellidos, u.telefono AS u_telefono
       FROM cita c
       JOIN mascota m  ON m.id_mascota = c.id_mascota
       JOIN usuario u  ON u.id_usuario = m.id_usuario
       JOIN servicio s ON s.id_servicio = c.id_servicio
       JOIN personal p ON p.id_personal = c.id_personal
      WHERE c.id_cita = $1`,
    [idCita],
  );
  if (r.rowCount === 0) throw AppError.noEncontrado('Cita no encontrada');
  const cita = r.rows[0];
  if (user.rol === 'Cliente' && cita.dueno !== user.id) {
    throw AppError.noEncontrado('Cita no encontrada');
  }
  if (user.rol === 'Personal' && cita.id_personal !== await idPersonalDe(user)) {
    throw AppError.noEncontrado('Cita no encontrada');
  }

  const trat = await query(`SELECT * FROM tratamiento WHERE id_cita = $1`, [idCita]);
  const cal = await query(`SELECT id_calificacion, puntaje, comentario, fecha FROM calificacion WHERE id_cita = $1`, [idCita]);
  const {
    dueno, m_nombre, m_especie, m_raza, s_nombre, s_duracion, s_categoria, p_nombre, p_cargo,
    u_nombres, u_apellidos, u_telefono, ...datos
  } = cita;
  const detalle = {
    ...datos,
    mascota: { nombre: m_nombre, especie: m_especie, raza: m_raza },
    servicio: s_nombre,
    categoria: s_categoria,
    duracion_min: s_duracion,
    personal: { nombre: p_nombre, cargo: p_cargo },
    tratamiento: trat.rows[0] ?? null,
    calificacion: cal.rows[0] ?? null,
  };
  // Solo quien atiende o administra recibe los datos de contacto del propietario.
  if (user.rol !== 'Cliente') {
    detalle.cliente = { nombres: u_nombres, apellidos: u_apellidos, telefono: u_telefono };
  }
  return detalle;
}

export async function cambiarEstado(user, idCita, nuevoEstado) {
  const cita = await obtener(user, idCita); // valida acceso
  const permitidas = TRANSICIONES[user.rol]?.[cita.estado] ?? [];
  if (!permitidas.includes(nuevoEstado)) {
    throw AppError.negocio('ESTADO_INVALIDO',
      `No se permite pasar de ${cita.estado} a ${nuevoEstado} con el rol ${user.rol}`);
  }
  // Una cita solo se marca Realizada el mismo día de la cita o después (zona del negocio).
  if (nuevoEstado === 'Realizada' && String(cita.fecha) > ahoraNegocio().fecha) {
    throw AppError.negocio('FECHA_NO_ALCANZADA',
      'Solo puedes marcar la cita como realizada el día de la cita o después');
  }
  // Al cerrar la cita (Realizada, No atendida, Cancelada) el aviso "en camino" deja de
  // tener sentido: se limpia para que ningún cliente vea una llegada estimada obsoleta.
  const r = await query(
    `UPDATE cita SET estado = $1,
            en_camino_desde  = CASE WHEN $3 THEN NULL ELSE en_camino_desde  END,
            llegada_estimada = CASE WHEN $3 THEN NULL ELSE llegada_estimada END
      WHERE id_cita = $2 RETURNING ${CITA_COLS}`,
    [nuevoEstado, idCita, nuevoEstado !== 'Confirmada'],
  );
  if (nuevoEstado === 'Cancelada') await avisos.citaCancelada(idCita, user.rol);
  return r.rows[0];
}

/**
 * El profesional asignado avisa que va en camino: fija en_camino_desde = ahora y
 * llegada_estimada = ahora + minutos. Repetirlo actualiza la estimación.
 * Solo citas Confirmadas y del día de hoy (zona del negocio).
 */
export async function enCamino(user, idCita, minutos) {
  const cita = await obtener(user, idCita); // valida que la cita sea suya (si no, 404)
  if (cita.estado !== 'Confirmada') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Solo puedes avisar que vas en camino a una cita Confirmada');
  }
  if (String(cita.fecha) !== ahoraNegocio().fecha) {
    throw AppError.negocio('FECHA_NO_ES_HOY', 'Solo puedes avisar que vas en camino el día de la cita');
  }
  await query(
    `UPDATE cita SET en_camino_desde = now(), llegada_estimada = now() + make_interval(mins => $2)
      WHERE id_cita = $1`,
    [idCita, minutos],
  );
  await avisos.citaEnCamino(idCita); // una sola vez por cita; repetir solo actualiza la estimación
  return obtener(user, idCita);
}

/** Registra el tratamiento de una cita Realizada (Personal asignado o Administrador). */
export async function registrarTratamiento(user, idCita, data) {
  const cita = await obtener(user, idCita);
  if (cita.estado !== 'Realizada') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Solo se registra tratamiento en citas Realizadas');
  }
  // El peso medido en la atención también pasa a ser el peso actual de la mascota.
  return withTransaction(async (client) => {
    const r = await client.query(
      `INSERT INTO tratamiento
         (id_cita, tipo_tratamiento, descripcion, medicamentos, dosis, recomendaciones,
          proximo_control, peso_kg)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [idCita, data.tipo_tratamiento, data.descripcion, data.medicamentos ?? null,
       data.dosis ?? null, data.recomendaciones ?? null, data.proximo_control ?? null,
       data.peso_kg ?? null],
    );
    if (data.peso_kg != null) {
      await client.query('UPDATE mascota SET peso_kg = $1 WHERE id_mascota = $2',
        [data.peso_kg, cita.id_mascota]);
    }
    return r.rows[0];
  });
}

/** Califica una cita Realizada (solo el Cliente dueño, una sola vez). */
export async function calificar(user, idCita, data) {
  const cita = await obtener(user, idCita);
  if (user.rol !== 'Cliente') throw AppError.sinPermiso('Solo el cliente califica la atención');
  if (cita.estado !== 'Realizada') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Solo se califica una cita Realizada');
  }
  if (cita.calificacion) throw AppError.negocio('YA_CALIFICADA', 'La cita ya fue calificada');

  try {
    const r = await query(
      `INSERT INTO calificacion (id_cita, id_usuario, puntaje, comentario)
       VALUES ($1,$2,$3,$4) RETURNING id_calificacion, id_cita, puntaje, comentario, fecha`,
      [idCita, user.id, data.puntaje, data.comentario ?? null],
    );
    return r.rows[0];
  } catch (err) {
    if (err.code === '23505') throw AppError.negocio('YA_CALIFICADA', 'La cita ya fue calificada');
    throw err;
  }
}

/**
 * Horarios de un día para un servicio (spec 07 §1). Asigna en cada horario libre al
 * profesional elegible con menos citas ese día (empate: menor id_personal).
 */
export async function disponibilidad({ id_servicio, fecha, excluir_cita: excluirCita = 0 }) {
  exigirFechaFutura(fecha);

  const s = await query(
    'SELECT duracion_min, requiere_veterinario, categoria, estado FROM servicio WHERE id_servicio = $1',
    [id_servicio],
  );
  if (s.rowCount === 0) throw AppError.noEncontrado('Servicio no encontrado');
  const servicio = s.rows[0];
  if (servicio.estado !== 'Activo') throw AppError.negocio('SERVICIO_INACTIVO', 'El servicio no está disponible');

  const elegibles = (await query(
    `SELECT id_personal, nombres || ' ' || apellidos AS nombre FROM personal
      WHERE estado = 'Disponible' AND ($1::text IS NULL OR cargo = $1)
      ORDER BY id_personal`,
    [cargoRequerido(servicio)],
  )).rows;

  const ocupadas = (await query(
    `SELECT id_personal, hora_inicio, hora_fin FROM cita
      WHERE fecha = $1 AND id_cita <> $2 AND estado NOT IN ${ESTADOS_LIBERAN}`,
    [fecha, excluirCita],
  )).rows.map((c) => ({ ...c, ini: aMinutos(c.hora_inicio), fin: aMinutos(c.hora_fin) }));

  const motivoDia = motivoSinAtencion(fecha); // festivo: sin horarios
  const carga = new Map(elegibles.map((p) => [p.id_personal, 0]));
  ocupadas.forEach((c) => { if (carga.has(c.id_personal)) carga.set(c.id_personal, carga.get(c.id_personal) + 1); });

  const ahora = ahoraNegocio();
  const esHoy = fecha === ahora.fecha;
  const horarios = [];
  for (let ini = JORNADA_INICIO; !motivoDia && ini + servicio.duracion_min <= JORNADA_FIN; ini += PASO_MIN) {
    if (esHoy && ini <= ahora.minutos) continue;
    const fin = ini + servicio.duracion_min;
    const libres = elegibles.filter((p) => !ocupadas.some(
      (c) => c.id_personal === p.id_personal && c.ini < fin && c.fin > ini,
    ));
    const base = { hora_inicio: aHHMM(ini), hora_fin: aHHMM(fin) };
    if (libres.length === 0) {
      horarios.push({ ...base, disponible: false });
    } else {
      const elegido = libres.reduce((a, b) => (carga.get(b.id_personal) < carga.get(a.id_personal) ? b : a));
      horarios.push({ ...base, disponible: true, id_personal: elegido.id_personal, personal: elegido.nombre });
    }
  }
  const motivo = motivoDia ?? (elegibles.length === 0 ? 'Sin profesionales disponibles para este servicio' : null);
  return { fecha, id_servicio, duracion_min: servicio.duracion_min, horarios, motivo_sin_horarios: motivo };
}
