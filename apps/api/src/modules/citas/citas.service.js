import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, aMinutos, aHHMM, fechaLarga } from '../../utils/tiempo.js';
import { usadosDeServicio } from '../suscripciones/uso.js';
import { liberarReservasVencidas } from './retencion.js';
import * as devoluciones from '../devoluciones/devoluciones.service.js';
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

/**
 * Valida todo lo que no depende de la concurrencia para reservar un horario: mascota (del cliente, o
 * cualquiera si quien reserva es el administrador), fecha, servicio y profesional. Devuelve el contexto
 * que usan `programar` (con plan) y el checkout de una atención individual (con pago).
 */
export async function validarReserva(user, data) {
  const m = user.rol === 'Administrador'
    ? await query(
      `SELECT u.direccion FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
        WHERE m.id_mascota = $1 AND m.estado = 'Activa'`, [data.id_mascota])
    : await query(
      `SELECT u.direccion FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
        WHERE m.id_mascota = $1 AND m.id_usuario = $2 AND m.estado = 'Activa'`,
      [data.id_mascota, user.id],
    );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  const direccionUsuario = m.rows[0].direccion;
  exigirFechaFutura(data.fecha, data.hora_inicio);
  exigirDiaAtendible(data.fecha);

  const s = await query(
    `SELECT nombre, duracion_min, requiere_veterinario, categoria, estado, precio_base FROM servicio WHERE id_servicio = $1`,
    [data.id_servicio],
  );
  if (s.rowCount === 0) throw AppError.noEncontrado('Servicio no encontrado');
  const servicio = s.rows[0];
  if (servicio.estado !== 'Activo') throw AppError.negocio('SERVICIO_INACTIVO', 'El servicio no está disponible');

  // La duración la fija el servicio (nunca el cliente) y la visita debe caber en la jornada.
  exigirDentroDeJornada(data.hora_inicio, servicio.duracion_min);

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
  return {
    servicio, direccionUsuario,
    // `hora_fin` del cuerpo se ignora siempre: se calcula con la duración del servicio.
    horaFin: sumarMinutos(data.hora_inicio, servicio.duracion_min),
  };
}

/**
 * Comprueba y reserva (bajo bloqueo de fila de la suscripción) una unidad del plan para un servicio:
 * el plan es de la mascota, está Activa, vigente a la fecha de la cita e incluye el servicio con
 * unidades disponibles. Debe llamarse dentro de la transacción que inserta/mueve la cita.
 */
async function exigirUsoDePlan(client, { idSuscripcion, idMascota, idServicio, fecha, idCitaActual = null }) {
  const sus = await client.query(
    `SELECT s.estado, s.fecha_fin, pl.nombre AS plan
       FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan
      WHERE s.id_suscripcion = $1 AND s.id_mascota = $2 FOR UPDATE OF s`,
    [idSuscripcion, idMascota],
  );
  if (sus.rowCount === 0) throw AppError.negocio('SUSCRIPCION_INVALIDA', 'La suscripción no es válida para esta mascota');
  const { estado, fecha_fin: fechaFin, plan } = sus.rows[0];
  if (estado === 'Pendiente' || estado === 'Cancelada') {
    throw AppError.negocio('SUSCRIPCION_INVALIDA', `Tu plan ${plan} ya no está activo. Puedes comprar otro plan o pagar esta atención por separado`);
  }
  if (estado === 'Vencida' || fechaFin < ahoraNegocio().fecha) {
    throw AppError.negocio('PLAN_VENCIDO',
      `Tu plan ${plan} venció el ${fechaLarga(fechaFin)}. Puedes comprar otro plan o pagar esta atención por separado`);
  }
  if (fecha > fechaFin) {
    throw AppError.negocio('PLAN_FUERA_DE_VIGENCIA',
      `Tu plan ${plan} vence el ${fechaLarga(fechaFin)}: elige una fecha hasta ese día o paga esta atención por separado`);
  }
  const inc = await client.query(
    `SELECT ps.cantidad_incluida::int AS n, sv.nombre FROM plan_servicio ps
       JOIN servicio sv ON sv.id_servicio = ps.id_servicio
       JOIN suscripcion s ON s.id_plan = ps.id_plan
      WHERE s.id_suscripcion = $1 AND ps.id_servicio = $2`,
    [idSuscripcion, idServicio],
  );
  if (inc.rowCount === 0) {
    const sv = await client.query('SELECT nombre FROM servicio WHERE id_servicio = $1', [idServicio]);
    throw AppError.negocio('SERVICIO_FUERA_DEL_PLAN',
      `Tu plan ${plan} no incluye ${sv.rows[0]?.nombre ?? 'este servicio'}. Puedes pagarlo por separado`);
  }
  let usados = await usadosDeServicio(client, idSuscripcion, idServicio);
  if (idCitaActual != null) { // al mover una cita del plan, ella misma ya cuenta
    const propia = await client.query(
      `SELECT 1 FROM cita WHERE id_cita = $1 AND id_suscripcion = $2 AND id_servicio = $3
          AND estado NOT IN ('Cancelada','No atendida')`, [idCitaActual, idSuscripcion, idServicio]);
    if (propia.rowCount > 0) usados -= 1;
  }
  if (usados >= inc.rows[0].n) {
    const n = inc.rows[0].n;
    throw AppError.negocio('PLAN_SIN_USOS',
      `Ya usaste las ${n} atenciones de «${inc.rows[0].nombre}» incluidas en tu plan ${plan} (${n} de ${n}). Puedes comprar otro plan o pagar esta atención por separado`);
  }
}

/**
 * Inserta la cita bajo el bloqueo de agenda del día (dos peticiones simultáneas no pueden tomar el
 * mismo horario). `estado`: 'Programada' (con plan, sin cobro del administrador) o 'Pendiente de pago'
 * (retiene el horario mientras se paga). Con `idSuscripcion` consume una unidad del plan.
 */
export async function insertarReserva(client, ctx, data, { estado, idSuscripcion = null }) {
  await bloquearAgendaDelDia(client, data.fecha);
  if (idSuscripcion != null) {
    await exigirUsoDePlan(client, {
      idSuscripcion, idMascota: data.id_mascota, idServicio: data.id_servicio, fecha: data.fecha,
    });
  }
  const overlap = await client.query(
    `SELECT 1 FROM cita
      WHERE id_personal = $1 AND fecha = $2 AND estado NOT IN ('Cancelada','No atendida')
        AND hora_inicio < $4::time AND hora_fin > $3::time`,
    [data.id_personal, data.fecha, data.hora_inicio, ctx.horaFin],
  );
  if (overlap.rowCount > 0) throw AppError.negocio('CITA_SOLAPADA', 'El personal ya tiene una cita en ese horario');
  const r = await client.query(
    `INSERT INTO cita
       (id_mascota, id_servicio, id_personal, id_suscripcion, fecha, hora_inicio, hora_fin,
        direccion_atencion, observaciones, estado)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING ${CITA_COLS}`,
    [data.id_mascota, data.id_servicio, data.id_personal, idSuscripcion,
     data.fecha, data.hora_inicio, ctx.horaFin,
     data.direccion_atencion ?? ctx.direccionUsuario, data.observaciones ?? null, estado],
  );
  return r.rows[0];
}

/**
 * Programa una cita. El cliente la agenda con su PLAN (id_suscripcion: consume una unidad); sin plan
 * debe pagarla por /pagos/checkout-cita, así que aquí se rechaza (PAGO_REQUERIDO). El administrador
 * puede crearla para un cliente sin cobro (cortesía/atención ya cobrada fuera de la plataforma).
 */
export async function programar(user, data) {
  const esAdmin = user.rol === 'Administrador';
  if (!esAdmin && data.id_suscripcion == null) {
    throw new AppError('PAGO_REQUERIDO', 409,
      'Para agendar sin plan debes pagar la atención: usa el pago individual del servicio');
  }
  await liberarReservasVencidas();
  const ctx = await validarReserva(user, data);
  const fila = await withTransaction((client) =>
    insertarReserva(client, ctx, data, { estado: 'Programada', idSuscripcion: data.id_suscripcion ?? null }));
  await avisos.citaProgramada(fila.id_cita); // nunca lanza: el correo no rompe el agendamiento
  return fila;
}

/** Bloquea (hasta el fin de la transacción) la agenda de una fecha: serializa quienes toman horarios ese día. */
export const bloquearAgendaDelDia = (client, fecha) =>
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
    // Una cita cubierta por un plan no puede quedar fuera de la vigencia de ese plan.
    const plan = (await client.query(
      `SELECT s.fecha_fin, pl.nombre FROM cita c JOIN suscripcion s ON s.id_suscripcion = c.id_suscripcion
         JOIN plan pl ON pl.id_plan = s.id_plan WHERE c.id_cita = $1`, [idCita])).rows[0];
    if (plan && fecha > plan.fecha_fin) {
      throw AppError.negocio('PLAN_FUERA_DE_VIGENCIA',
        `Esta cita está cubierta por tu plan ${plan.nombre}, que vence el ${fechaLarga(plan.fecha_fin)}: elige una fecha hasta ese día`);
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
  if (user.rol !== 'Cliente') {
    // Una reserva por pagar aún no es una atención: ni la agenda del personal ni los conteos del
    // administrador la incluyen (el administrador la ve solo si la pide por estado).
    if (!(user.rol === 'Administrador' && filtros.estado === 'Pendiente de pago')) cond.push(`c.estado <> 'Pendiente de pago'`);
  } else {
    await liberarReservasVencidas();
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
  if (user.rol === 'Personal' && (cita.id_personal !== await idPersonalDe(user) || cita.estado === 'Pendiente de pago')) {
    throw AppError.noEncontrado('Cita no encontrada');
  }

  const pagoCita = await devoluciones.pagoAprobadoDeCita({ query }, idCita);
  const devolucion = await devoluciones.deCita({ query }, idCita);
  const plan = cita.id_suscripcion
    ? (await query(`SELECT pl.nombre FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan WHERE s.id_suscripcion = $1`,
      [cita.id_suscripcion])).rows[0]
    : null;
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
    // Cómo se cubre la atención: con un plan (cada cita usa una unidad) o con un pago individual.
    plan: plan ? { id_suscripcion: cita.id_suscripcion, nombre: plan.nombre } : null,
    cobro: pagoCita ? {
      valor: pagoCita.valor, referencia: pagoCita.referencia, medio_pago: pagoCita.medio_pago,
      // Qué pasaría si el cliente cancelara ahora (la web lo anuncia antes de confirmar).
      devolucion_si_cancela: devoluciones.correspondeDevolver('Cliente', cita) && pagoCita.estado === 'Aprobado',
      devolucion_metodo: devoluciones.metodoDe(pagoCita),
    } : null,
    devolucion,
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
  // La fila se bloquea y el estado se relee: dos cancelaciones simultáneas no pueden crear dos
  // devoluciones (la segunda ve la cita ya cancelada y recibe ESTADO_INVALIDO).
  const { fila, devolucion } = await withTransaction(async (client) => {
    const vigente = (await client.query('SELECT estado FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];
    if (vigente.estado !== cita.estado) {
      throw AppError.negocio('ESTADO_INVALIDO', `La cita ya está ${vigente.estado.toLowerCase()}`);
    }
    // El cliente no cancela una visita que ya empezó (ni recupera uso ni dinero). El equipo sí puede
    // cerrarla, pero sin devolución de dinero (ver `correspondeDevolver`).
    if (nuevoEstado === 'Cancelada' && user.rol === 'Cliente' && minutosHastaInicio(String(cita.fecha).slice(0, 10), cita.hora_inicio) < 0) {
      throw AppError.negocio('CITA_YA_INICIADA', 'La visita ya empezó: no se puede cancelar. Escríbenos si hubo un problema');
    }
    // Al cerrar la cita (Realizada, No atendida, Cancelada) el aviso "en camino" deja de
    // tener sentido: se limpia para que ningún cliente vea una llegada estimada obsoleta.
    const r = await client.query(
      `UPDATE cita SET estado = $1,
              en_camino_desde  = CASE WHEN $3 THEN NULL ELSE en_camino_desde  END,
              llegada_estimada = CASE WHEN $3 THEN NULL ELSE llegada_estimada END
        WHERE id_cita = $2 RETURNING ${CITA_COLS}`,
      [nuevoEstado, idCita, nuevoEstado !== 'Confirmada'],
    );
    // Cancelar una atención pagada individualmente genera su devolución (en la misma transacción).
    const dev = nuevoEstado === 'Cancelada'
      ? await devoluciones.solicitarEnTransaccion(client, cita, { rol: user.rol, idUsuario: user.id })
      : null;
    return { fila: r.rows[0], devolucion: dev };
  });
  if (nuevoEstado === 'Cancelada') await avisos.citaCancelada(idCita, user.rol);
  await devoluciones.despuesDeSolicitar(devolucion);
  if (nuevoEstado !== 'Cancelada') return fila;
  // Lo que ocurrió con el cobro/uso, para que el cliente lo vea de inmediato.
  const dev = devolucion ? await devoluciones.deCita({ query }, idCita) : null;
  return { ...fila, devolucion: dev, plan_uso_devuelto: cita.id_suscripcion != null };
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
  await liberarReservasVencidas(); // una reserva sin pagar a tiempo devuelve su horario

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
  const motivo = motivoDia
    ?? (elegibles.length === 0 ? 'Sin profesionales disponibles para este servicio' : null)
    ?? (esHoy && horarios.length === 0 ? 'Hoy ya no hay horarios disponibles' : null);
  return { fecha, id_servicio, duracion_min: servicio.duracion_min, horarios, motivo_sin_horarios: motivo };
}
