import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, aMinutos, aHHMM, fechaLarga } from '../../utils/tiempo.js';
import { usadosDeServicio, sqlConsume, consumeUso, pagadoEnModo } from '../suscripciones/uso.js';
import { liberarReservasVencidas, MOTIVOS_PAGO } from './retencion.js';
import * as devoluciones from '../devoluciones/devoluciones.service.js';
import { exigirDiaAtendible, motivoSinAtencion } from '../../utils/festivos.js';
import * as avisos from '../notificaciones/notificaciones.service.js';
import { hayChoque, citasOcupadas } from '../../utils/agenda.js';
import { exigirCobertura } from './cobertura.js';
import { personalAsignableSql } from '../personal/asignable.js';
import { condicionesParaCita, VETERINARIO } from '../salud/acceso.js';
import { registrarProduccion } from '../finanzas/produccion.js';

// Jornada de atención a domicilio (spec 07): 08:00–18:00 en pasos de 30 min.
const JORNADA_INICIO = 8 * 60;
const JORNADA_FIN = 18 * 60;
const PASO_MIN = 30;
// Una cita no se reprograma cuando faltan menos de estos minutos para su inicio (env: CITA_REPROGRAMAR_ANTELACION_MIN).
export const ANTELACION_REPROGRAMAR_MIN = env.citaReprogramarAntelacionMin;

/** Rechaza fechas pasadas y, para hoy, horas ya iniciadas (zona del negocio). */
function exigirFechaFutura(fecha, horaInicio) {
  const ahora = ahoraNegocio();
  if (fecha < ahora.fecha || (fecha === ahora.fecha && horaInicio && aMinutos(horaInicio) <= ahora.minutos)) {
    throw AppError.negocio('FECHA_INVALIDA', 'La fecha y hora deben ser posteriores al momento actual');
  }
}

const CITA_COLS = 'id_cita, id_mascota, id_servicio, id_personal, id_suscripcion, id_ruta, fecha, hora_inicio, hora_fin, direccion_atencion, ciudad_atencion, orden_en_ruta, estado, observaciones, fecha_creacion, en_camino_desde, llegada_estimada, motivo_no_atendida';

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

/** 120 → «2 horas»; 90 → «90 minutos». */
export const textoMinutos = (min) => (min % 60 === 0
  ? `${min / 60} ${min === 60 ? 'hora' : 'horas'}` : `${min} minutos`);

/**
 * Anticipación mínima para reservar (informe QA §6.1): una visita se agenda, se paga o se reprograma con al menos
 * `CITA_ANTELACION_MIN` minutos de antelación. SOLO el administrador puede saltársela (urgencias). No aplica a la compra
 * de planes (no tienen horario) ni a un pago aprobado tarde (`aplicarACita`: ahí solo cuenta el traslado).
 * Una hora exacta cuenta: a la 1:30 p. m. el cupo de las 3:30 p. m. se ofrece (faltan 120 min); a la 1:36 p. m., el de las 4:00.
 */
export function exigirAnticipacion(user, fecha, horaInicio) {
  if (user.rol === 'Administrador') return;
  if (minutosHastaInicio(fecha, horaInicio) < env.citaAntelacionMin) {
    throw AppError.negocio('ANTICIPACION_INSUFICIENTE',
      `Las visitas se reservan con al menos ${textoMinutos(env.citaAntelacionMin)} de anticipación. Elige un horario más adelante`);
  }
}

/**
 * Valida todo lo que no depende de la concurrencia para reservar un horario: mascota (del cliente, o
 * cualquiera si quien reserva es el administrador), ciudad de la visita (cobertura), fecha, anticipación, servicio y
 * profesional. Devuelve el contexto que usan `programar` (con plan) y el checkout de una atención individual (con pago).
 * Todo esto ocurre ANTES de crear la cita o el pago.
 */
export async function validarReserva(user, data, { reservaVigente = false } = {}) {
  const m = user.rol === 'Administrador'
    ? await query(
      `SELECT u.direccion, u.ciudad FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
        WHERE m.id_mascota = $1 AND m.estado = 'Activa'`, [data.id_mascota])
    : await query(
      `SELECT u.direccion, u.ciudad FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
        WHERE m.id_mascota = $1 AND m.id_usuario = $2 AND m.estado = 'Activa'`,
      [data.id_mascota, user.id],
    );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  const direccionUsuario = m.rows[0].direccion;
  // La ciudad de la visita la elige quien agenda; si no la envía (clientes antiguos de la API) vale la del perfil del
  // propietario. Siempre debe estar en la lista de cobertura, también para el administrador.
  const ciudad = exigirCobertura(data.ciudad_atencion ?? m.rows[0].ciudad);
  exigirFechaFutura(data.fecha, data.hora_inicio);
  // `reservaVigente`: el cliente reintenta pagar una reserva suya que sigue pendiente y vigente para ESTE mismo horario
  // (la devuelve `crearCheckoutCita` tal cual). La anticipación se le exigió cuando la apartó; no se le vuelve a exigir
  // porque el reloj siguió corriendo mientras pagaba. Todo lo demás (ciudad, mascota, servicio, fecha futura) se valida igual.
  if (!reservaVigente) exigirAnticipacion(user, data.fecha, data.hora_inicio);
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

  const per = await query(`SELECT p.cargo, ${personalAsignableSql('p')} AS asignable FROM personal p WHERE p.id_personal = $1`, [data.id_personal]);
  if (per.rowCount === 0) throw AppError.noEncontrado('Personal no encontrado');
  const personal = per.rows[0];
  if (!personal.asignable) {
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
    servicio, direccionUsuario, ciudad,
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
  if (!await pagadoEnModo(client, idSuscripcion)) {
    throw AppError.negocio('SUSCRIPCION_INVALIDA',
      `Tu plan ${plan} se pagó en otro modo de pago y ahora no se puede usar. Puedes comprar otro plan o pagar esta atención por separado`);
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
      `SELECT 1 FROM cita c WHERE c.id_cita = $1 AND c.id_suscripcion = $2 AND c.id_servicio = $3
          AND ${sqlConsume('c')}`, [idCitaActual, idSuscripcion, idServicio]);
    if (propia.rowCount > 0) usados -= 1;
  }
  if (usados >= inc.rows[0].n) {
    const n = inc.rows[0].n;
    throw AppError.negocio('PLAN_SIN_USOS',
      `Ya usaste ${n === 1 ? 'la atención' : `las ${n} atenciones`} de «${inc.rows[0].nombre}» ${n === 1 ? 'incluida' : 'incluidas'} en tu plan ${plan} (${n} de ${n}). Puedes comprar otro plan o pagar esta atención por separado`);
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
  // Bajo el bloqueo de agenda del día: choque con otra visita del profesional (traslado incluido).
  const ocupadas = await citasOcupadas(client, { fecha: data.fecha, idPersonal: data.id_personal });
  if (hayChoque(aMinutos(data.hora_inicio), aMinutos(ctx.horaFin), ocupadas)) {
    throw AppError.negocio('CITA_SOLAPADA',
      'El profesional ya tiene una visita en ese horario o muy cerca de él (necesita tiempo para el traslado). Elige otro horario');
  }
  const r = await client.query(
    `INSERT INTO cita
       (id_mascota, id_servicio, id_personal, id_suscripcion, fecha, hora_inicio, hora_fin,
        direccion_atencion, ciudad_atencion, observaciones, estado)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING ${CITA_COLS}`,
    [data.id_mascota, data.id_servicio, data.id_personal, idSuscripcion,
     data.fecha, data.hora_inicio, ctx.horaFin,
     data.direccion_atencion ?? ctx.direccionUsuario, ctx.ciudad, data.observaciones ?? null, estado],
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
      `El horario debe estar entre las 8:00\u00a0a.\u00a0m. y las 6:00\u00a0p.\u00a0m., en pasos de ${PASO_MIN} minutos, y terminar antes del cierre`);
  }
}

/** Minutos que faltan para el inicio de una cita (fecha 'YYYY-MM-DD' + hora), en la zona del negocio. */
function minutosHastaInicio(fecha, horaInicio) {
  const ahora = ahoraNegocio();
  const dias = (Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${ahora.fecha}T00:00:00Z`)) / 86400000;
  return dias * 1440 + aMinutos(horaInicio) - ahora.minutos;
}

/** ¿La visita ya empezó? (su hora de inicio, en la zona del negocio, llegó o pasó). */
const visitaYaEmpezo = (fecha, horaInicio) => minutosHastaInicio(String(fecha).slice(0, 10), String(horaInicio).slice(0, 5)) <= 0;

// Colombia no tiene horario de verano: el desfase de Bogotá es fijo.
const inicioMs = (fecha, hora) => Date.parse(`${String(fecha).slice(0, 10)}T${String(hora).slice(0, 5)}:00-05:00`);
/** Instante (ms) → ISO con la zona de Bogotá: 2026-12-28T09:00:00-05:00. */
const isoBogota = (ms) => `${new Date(ms - 5 * 3600000).toISOString().slice(0, 19)}-05:00`;
const hhmmBogota = (ms) => new Date(ms - 5 * 3600000).toISOString().slice(11, 16);

/** Políticas de tiempo que la web muestra (y nunca repite como números fijos). */
export function politicas() {
  return {
    cancelar_antelacion_min: env.citaCancelarAntelacionMin,
    reprogramar_antelacion_min: env.citaReprogramarAntelacionMin,
    no_atendida_espera_min: env.citaNoAtendidaEsperaMin,
    politica_no_atendida_activa: env.politicaNoAtendidaActiva,
  };
}

/**
 * Elige al profesional para un horario: el actual si sigue libre; si no, el elegible libre con
 * menos citas ese día (empate: menor id_personal), igual que `disponibilidad`. null si no hay.
 */
async function profesionalParaHorario(client, { servicio, fecha, ini, fin, idCita, idPersonalActual }) {
  const elegibles = (await client.query(
    `SELECT p.id_personal FROM personal p
      WHERE ${personalAsignableSql('p')} AND ($1::text IS NULL OR p.cargo = $1) ORDER BY p.id_personal`,
    [cargoRequerido(servicio)],
  )).rows.map((p) => p.id_personal);
  const ocupadas = await citasOcupadas(client, { fecha, excluirCita: idCita });
  const libres = elegibles.filter((id) => !hayChoque(ini, fin, ocupadas.filter((c) => c.id_personal === id)));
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
  exigirAnticipacion(user, fecha, hora); // el NUEVO horario; solo el administrador puede saltarse la anticipación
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
    await exigirSinFormulaVigente(client, idCita, 'no se puede reprogramar');
    // Una cita cubierta por un plan no puede quedar fuera de la vigencia de ese plan.
    const plan = (await client.query(
      `SELECT s.id_suscripcion, s.fecha_fin, pl.nombre FROM cita c JOIN suscripcion s ON s.id_suscripcion = c.id_suscripcion
         JOIN plan pl ON pl.id_plan = s.id_plan WHERE c.id_cita = $1`, [idCita])).rows[0];
    if (plan && !await pagadoEnModo(client, plan.id_suscripcion)) {
      throw AppError.negocio('SUSCRIPCION_INVALIDA',
        `Esta cita usa el plan ${plan.nombre}, pagado en otro modo de pago: no se puede reprogramar. Se puede cancelar`);
    }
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
        AND tipo IN ('cita_confirmada','cita_recordatorio_24h','cita_recordatorio_2h','cita_en_camino','cita_en_camino_personal',
                     'cita_reprogramada','cita_reprogramada_personal','cita_reprogramada_liberada','profesional_no_puede')`,
      [idCita],
    );
    const r = await client.query(
      `UPDATE cita SET fecha = $2, hora_inicio = $3, hora_fin = $4, id_personal = $5, estado = 'Programada',
              en_camino_desde = NULL, llegada_estimada = NULL,
              -- El aviso «no puedo atenderla» era de ese horario: si cambia la fecha, la hora o el profesional, deja de valer.
              no_puede_motivo = NULL, no_puede_en = NULL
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
  if (filtros.desde) { cond.push(`c.fecha >= $${i++}`); params.push(filtros.desde); }
  if (filtros.hasta) { cond.push(`c.fecha <= $${i++}`); params.push(filtros.hasta); }
  if (filtros.id_personal) { cond.push(`c.id_personal = $${i++}`); params.push(filtros.id_personal); }
  if (filtros.id_mascota) { cond.push(`c.id_mascota = $${i++}`); params.push(filtros.id_mascota); }

  const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
  // Solo el equipo ve si el profesional avisó que no puede atender; solo el administrador, el nombre del cliente (P2-5).
  const extra = user.rol === 'Cliente' ? ''
    : `, c.no_puede_en${user.rol === 'Administrador' ? ", u.nombres || ' ' || u.apellidos AS cliente" : ''}`;
  const r = await query(
    `SELECT ${qualify(CITA_COLS, 'c')}, m.nombre AS mascota, m.especie, s.nombre AS servicio,
            p.nombres || ' ' || p.apellidos AS personal${extra}
       FROM cita c
       JOIN mascota m  ON m.id_mascota = c.id_mascota
       JOIN usuario u  ON u.id_usuario = m.id_usuario
       JOIN servicio s ON s.id_servicio = c.id_servicio
       JOIN personal p ON p.id_personal = c.id_personal
       ${where}
      ORDER BY c.fecha DESC, c.hora_inicio`,
    params,
  );
  return r.rows;
}

/** 'HH:MM' → «9:15 a. m.» (para los mensajes de error), con espacios que no se parten (\u00a0). */
function hora12(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}\u00a0${h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`;
}

/**
 * Cuándo se habilita cada acción según la política (la web solo lo muestra, nunca calcula la regla):
 *  · realizable_desde: la hora de inicio (con la política apagada: el comienzo del día de la cita, como antes).
 *  · no_atendida_desde: Personal, inicio + espera; Administrador, el inicio (puede saltarse la espera, con nota).
 *  · cancelable_hasta / reprogramable_hasta: último instante en que el cliente puede cancelar / reprogramar.
 */
function ventanas(rol, cita) {
  const ini = inicioMs(cita.fecha, cita.hora_inicio);
  const activa = env.politicaNoAtendidaActiva;
  const abierta = ['Programada', 'Confirmada'].includes(cita.estado);
  const confirmada = cita.estado === 'Confirmada';
  return {
    cancelable_hasta: abierta ? isoBogota(ini - env.citaCancelarAntelacionMin * 60000) : null,
    reprogramable_hasta: abierta ? isoBogota(ini - env.citaReprogramarAntelacionMin * 60000) : null,
    realizable_desde: confirmada && rol !== 'Cliente'
      ? isoBogota(activa ? ini : inicioMs(cita.fecha, '00:00')) : null,
    no_atendida_desde: confirmada && rol !== 'Cliente' && activa
      ? isoBogota(ini + (rol === 'Personal' ? env.citaNoAtendidaEsperaMin * 60000 : 0)) : null,
  };
}

/** Trae una cita verificando acceso (Cliente dueño, Personal asignado o Administrador). */
export async function obtener(user, idCita) {
  const r = await query(
    `SELECT c.*, m.id_usuario AS dueno,
            m.nombre AS m_nombre, m.especie AS m_especie, m.raza AS m_raza,
            m.condiciones_medicas AS m_condiciones, m.sexo AS m_sexo, m.fecha_nacimiento AS m_nacimiento,
            m.esterilizado AS m_esterilizado,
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
    ? (await query(`SELECT pl.nombre, s.fecha_fin, s.estado FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan WHERE s.id_suscripcion = $1`,
      [cita.id_suscripcion])).rows[0]
    : null;
  const trat = await query(`SELECT * FROM tratamiento WHERE id_cita = $1`, [idCita]);
  const cal = await query(`SELECT id_calificacion, puntaje, comentario, fecha FROM calificacion WHERE id_cita = $1`, [idCita]);
  const {
    dueno, m_nombre, m_especie, m_raza, m_condiciones, m_sexo, m_nacimiento, m_esterilizado,
    s_nombre, s_duracion, s_categoria, p_nombre, p_cargo, u_nombres, u_apellidos, u_telefono, ...datos
  } = cita;
  const v = ventanas(user.rol, cita);
  const detalle = {
    ...datos,
    mascota: { nombre: m_nombre, especie: m_especie, raza: m_raza },
    servicio: s_nombre,
    categoria: s_categoria,
    duracion_min: s_duracion,
    personal: { nombre: p_nombre, cargo: p_cargo },
    // Qué pasó con el uso del plan: 'incluido' (cuenta), 'descontado' (el cliente no estuvo) o 'devuelto'.
    plan: plan ? {
      id_suscripcion: cita.id_suscripcion, nombre: plan.nombre,
      uso: consumeUso(cita) ? (cita.estado === 'No atendida' ? 'descontado' : 'incluido') : 'devuelto',
    } : null,
    cobro: pagoCita ? {
      valor: pagoCita.valor, referencia: pagoCita.referencia, medio_pago: pagoCita.medio_pago,
      // Qué pasaría si el cliente cancelara ahora (la web lo anuncia antes de confirmar).
      devolucion_si_cancela: devoluciones.correspondeDevolver('Cliente', cita) && pagoCita.estado === 'Aprobado'
        && minutosHastaInicio(String(cita.fecha).slice(0, 10), cita.hora_inicio) >= env.citaCancelarAntelacionMin,
      devolucion_metodo: devoluciones.metodoDe(pagoCita),
    } : null,
    devolucion,
    // La reserva se canceló porque el pago se rechazó o venció: nunca llegó a «Programada» (la web no marca ese paso).
    cancelada_por_pago: cita.estado === 'Cancelada' && MOTIVOS_PAGO.includes(cita.motivo_cancelacion),
    tratamiento: sinClinicoParaAdmin(user, trat.rows[0]),
    calificacion: cal.rows[0] ?? null,
    cancelable_hasta: v.cancelable_hasta,
    reprogramable_hasta: v.reprogramable_hasta,
  };
  // Plan pagado en el otro modo de pago: la cita no se puede reprogramar y la web no debe ofrecerlo (a ningún rol).
  if (plan && !await pagadoEnModo({ query }, cita.id_suscripcion)) detalle.plan.otro_modo = true;
  if (user.rol !== 'Cliente') {
    // Solo quien atiende o administra recibe los datos de contacto del propietario...
    detalle.cliente = { nombres: u_nombres, apellidos: u_apellidos, telefono: u_telefono };
    // ...y la información de SEGURIDAD de la mascota (alergias, condiciones), aunque el cliente haya retirado la
    // autorización de datos de la mascota: quien entra a la casa debe saberla siempre.
    Object.assign(detalle.mascota, {
      condiciones_medicas: m_condiciones, sexo: m_sexo, fecha_nacimiento: m_nacimiento, esterilizado: m_esterilizado,
      condiciones: await condicionesParaCita(user, cita),
    });
    detalle.realizable_desde = v.realizable_desde;
    detalle.no_atendida_desde = v.no_atendida_desde;
    if (plan && detalle.plan.uso === 'devuelto' && cita.estado === 'No atendida'
        && (plan.estado === 'Vencida' || plan.fecha_fin < ahoraNegocio().fecha)
        && await pagadoEnModo({ query }, cita.id_suscripcion)) {
      // El uso volvió a un plan que ya venció: al cliente no le sirve sin ampliar la vigencia (lo decide el administrador).
      detalle.plan.requiere_extension = true;
      detalle.plan.fecha_fin = plan.fecha_fin;
    }
  } else {
    // Al cliente: qué pasó, sin la nota interna del profesional ni los datos de quién autorizó la excepción.
    delete detalle.nota_no_atendida;
    delete detalle.excepcion_por;
    delete detalle.excepcion_en;
    delete detalle.excepcion_motivo;
    delete detalle.no_puede_motivo; // aviso interno del profesional a la administración
    delete detalle.no_puede_en;
    // La devolución se proyecta a lo que el cliente necesita saber: nada de motivos internos ni de notas del equipo.
    if (detalle.devolucion) {
      const { id_devolucion, estado, metodo, monto, fecha_solicitud, fecha_proceso } = detalle.devolucion;
      detalle.devolucion = { id_devolucion, estado, metodo, monto, fecha_solicitud, fecha_proceso };
    }
  }
  return detalle;
}

/** Reglas de «No atendida» (política activa). Devuelve { motivo, nota } o lanza el error de negocio. */
function validarInasistencia(rol, cita, { nota, motivo }) {
  const faltan = minutosHastaInicio(String(cita.fecha).slice(0, 10), cita.hora_inicio);
  const espera = env.citaNoAtendidaEsperaMin;
  const exigirNota = () => {
    if (!nota) throw AppError.negocio('NOTA_REQUERIDA', 'Escribe una nota de lo ocurrido (por ejemplo, a quién llamaste y qué te dijeron)');
  };
  if (rol === 'Personal') {
    if (motivo && motivo !== 'Cliente ausente') {
      throw AppError.sinPermiso('Solo la administración puede registrar que el profesional no asistió');
    }
    if (faltan > -espera) {
      const desde = hhmmBogota(inicioMs(cita.fecha, cita.hora_inicio) + espera * 60000);
      throw AppError.negocio('NO_ATENDIDA_PRONTO',
        `Podrás marcarla como no atendida desde las ${hora12(desde)}, ${espera} minutos después de la hora de inicio`);
    }
    exigirNota();
    return { motivo: 'Cliente ausente', nota };
  }
  // Administrador: puede saltarse la espera, pero con nota; y es el único que registra «Profesional no asistió».
  const m = motivo ?? 'Cliente ausente';
  if (m === 'Cliente ausente' && cita.estado !== 'Confirmada') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Para registrar que el cliente no estuvo, la visita debe estar confirmada');
  }
  if (faltan > 0) {
    throw AppError.negocio('NO_ATENDIDA_PRONTO',
      `Podrás marcarla como no atendida desde las ${hora12(String(cita.hora_inicio).slice(0, 5))}, la hora de inicio. Antes de esa hora, cancélala`);
  }
  exigirNota();
  return { motivo: m, nota };
}

/**
 * Con una fórmula vigente la visita no se cancela, no queda «No atendida», no cambia de profesional ni se reprograma: primero hay
 * que anularla (si no, quien la emitió dejaría de ver la visita). Se llama con la cita bloqueada. `que` completa la frase.
 */
async function exigirSinFormulaVigente(db, idCita, que) {
  const f = (await db.query(
    `SELECT f.consecutivo, p.estado AS profesional FROM formula f JOIN personal p ON p.id_personal = f.id_personal
      WHERE f.id_cita = $1 AND f.anulada_en IS NULL`, [idCita])).rows[0];
  if (!f) return;
  const quien = f.profesional === 'Inactivo' ? 'la administración, porque quien la emitió está desactivado' : 'el veterinario que la emitió';
  throw new AppError('FORMULA_VIGENTE', 409,
    `Esta visita tiene la fórmula vigente ${f.consecutivo} y ${que}. Primero la debe anular ${quien}.`);
}

/**
 * Cambia el estado de una cita. `extra` = { nota, motivo }:
 *  · «Realizada»: desde la hora de inicio (política activa; apagada, desde el día de la cita).
 *  · «No atendida»: el profesional solo desde `CITA_NO_ATENDIDA_ESPERA_MIN` minutos después del inicio, desde Confirmada,
 *    con nota y siempre «Cliente ausente». El administrador puede saltarse la espera (con nota) y registrar también
 *    «Profesional no asistió», desde Programada o Confirmada. «Cliente ausente» consume el uso o el pago;
 *    «Profesional no asistió» devuelve el uso o crea la devolución, en la misma transacción.
 *  · «Cancelada»: el cliente hasta `CITA_CANCELAR_ANTELACION_MIN` antes; el administrador siempre, con motivo.
 */
export async function cambiarEstado(user, idCita, nuevoEstado, extra = {}) {
  const cita = await obtener(user, idCita); // valida acceso
  const politica = env.politicaNoAtendidaActiva;
  let permitidas = TRANSICIONES[user.rol]?.[cita.estado] ?? [];
  // Solo el administrador registra que el profesional no llegó, y puede hacerlo también con la visita sin confirmar.
  if (politica && user.rol === 'Administrador' && cita.estado === 'Programada') permitidas = [...permitidas, 'No atendida'];
  if (!permitidas.includes(nuevoEstado)) {
    throw AppError.negocio('ESTADO_INVALIDO',
      `No se permite pasar de ${cita.estado} a ${nuevoEstado} con el rol ${user.rol}`);
  }
  const fechaCita = String(cita.fecha).slice(0, 10);
  if (nuevoEstado === 'Realizada') {
    if (politica) {
      if (minutosHastaInicio(fechaCita, cita.hora_inicio) > 0) {
        throw AppError.negocio('VISITA_NO_INICIADA',
          `Podrás marcarla como realizada desde las ${hora12(String(cita.hora_inicio).slice(0, 5))}, la hora de inicio`);
      }
    } else if (fechaCita > ahoraNegocio().fecha) {
      // Política apagada (producción): se mantiene la regla anterior, por día.
      throw AppError.negocio('FECHA_NO_ALCANZADA',
        'Solo puedes marcar la cita como realizada el día de la cita o después');
    }
  }
  const inasistencia = nuevoEstado === 'No atendida' && politica ? validarInasistencia(user.rol, cita, extra) : null;
  // Quien cancela por el cliente (administrador o profesional) deja el motivo: el cliente lo ve en su cita.
  const cancelaEquipo = nuevoEstado === 'Cancelada' && user.rol !== 'Cliente';
  if (cancelaEquipo && !extra.nota) {
    throw AppError.negocio('MOTIVO_REQUERIDO', 'Escribe el motivo de la cancelación: el cliente lo verá');
  }
  // El profesional no cancela una visita que ya empezó: usa «No atendida» o avisa a un administrador.
  if (nuevoEstado === 'Cancelada' && user.rol === 'Personal' && minutosHastaInicio(fechaCita, cita.hora_inicio) < 0) {
    throw AppError.negocio('CITA_YA_INICIADA',
      'La visita ya empezó: no se puede cancelar. Si nadie atendió, márcala como no atendida; si no, avisa a la administración');
  }
  // La fila se bloquea y el estado se relee: dos cancelaciones simultáneas no pueden crear dos
  // devoluciones (la segunda ve la cita ya cancelada y recibe ESTADO_INVALIDO).
  const { fila, devolucion } = await withTransaction(async (client) => {
    const vigente = (await client.query('SELECT estado, id_personal FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];
    // El profesional se autorizó con la vista de arriba: si la administración le pasó la visita a otro mientras tanto,
    // para él ya no existe (no puede confirmarla, cerrarla ni cancelarla).
    if (user.rol === 'Personal' && vigente.id_personal !== cita.id_personal) {
      throw AppError.noEncontrado('Cita no encontrada');
    }
    if (vigente.estado !== cita.estado) {
      throw AppError.negocio('ESTADO_INVALIDO', `La cita ya está ${vigente.estado.toLowerCase()}`);
    }
    // El cliente no cancela una visita que ya empezó ni con menos antelación que la configurada (ni recupera uso ni
    // dinero). El equipo sí puede cerrarla, pero sin devolución automática de una visita ya iniciada (ver `correspondeDevolver`).
    if (nuevoEstado === 'Cancelada' && user.rol === 'Cliente') {
      const faltan = minutosHastaInicio(fechaCita, cita.hora_inicio);
      if (faltan < 0) {
        throw AppError.negocio('CITA_YA_INICIADA', 'La visita ya empezó: no se puede cancelar. Escríbenos si hubo un problema');
      }
      if (faltan < env.citaCancelarAntelacionMin) {
        throw AppError.negocio('CANCELACION_TARDIA',
          `Ya no puedes cancelar desde la app: solo se puede hasta ${env.citaCancelarAntelacionMin / 60} horas antes de la visita. Escríbenos y revisaremos tu caso`);
      }
    }
    // La cita está bloqueada y la emisión también la bloquea: no se puede emitir una fórmula entre esta revisión y el cambio.
    if (nuevoEstado === 'Cancelada') await exigirSinFormulaVigente(client, idCita, 'no puede quedar cancelada');
    if (nuevoEstado === 'No atendida') await exigirSinFormulaVigente(client, idCita, 'no puede quedar como no atendida');
    // Al cerrar la cita (Realizada, No atendida, Cancelada) el aviso "en camino" deja de
    // tener sentido: se limpia para que ningún cliente vea una llegada estimada obsoleta.
    const r = await client.query(
      `UPDATE cita SET estado = $1,
              en_camino_desde  = CASE WHEN $3 THEN NULL ELSE en_camino_desde  END,
              llegada_estimada = CASE WHEN $3 THEN NULL ELSE llegada_estimada END,
              motivo_no_atendida = COALESCE($4, motivo_no_atendida),
              nota_no_atendida   = COALESCE($5, nota_no_atendida),
              motivo_cancelacion = COALESCE($6, motivo_cancelacion),
              -- Quien confirma (el profesional o la administración) resuelve el aviso «no puedo atenderla».
              no_puede_motivo = CASE WHEN $3 THEN no_puede_motivo ELSE NULL END,
              no_puede_en     = CASE WHEN $3 THEN no_puede_en     ELSE NULL END
        WHERE id_cita = $2 RETURNING ${CITA_COLS}`,
      [nuevoEstado, idCita, nuevoEstado !== 'Confirmada', inasistencia?.motivo ?? null, inasistencia?.nota ?? null,
        cancelaEquipo ? extra.nota : null],
    );
    // Cancelar una atención pagada individualmente genera su devolución (en la misma transacción); también
    // cuando el profesional no asistió: la visita ya empezó, pero el dinero se devuelve igual (única vía forzada).
    let dev = null;
    if (nuevoEstado === 'Cancelada') {
      dev = await devoluciones.solicitarEnTransaccion(client, cita, {
        rol: user.rol, idUsuario: user.id,
        motivo: cancelaEquipo ? `Cita cancelada por el equipo: ${extra.nota}`.slice(0, 255) : undefined,
      });
    } else if (inasistencia?.motivo === 'Profesional no asistió') {
      dev = await devoluciones.solicitarEnTransaccion(client, cita, {
        rol: user.rol, idUsuario: user.id, motivo: 'El profesional no asistió', forzar: true,
      });
    }
    // Finanzas: la visita realizada, o con cliente ausente, produce valor para el profesional. Misma transacción: si esto falla,
    // la cita NO queda cerrada.
    if (nuevoEstado === 'Realizada' || inasistencia?.motivo === 'Cliente ausente') await registrarProduccion(client, idCita);
    return { fila: r.rows[0], devolucion: dev };
  });
  if (nuevoEstado === 'Confirmada') await avisos.citaConfirmada(idCita); // nunca lanza (P2-2)
  if (nuevoEstado === 'Realizada') await avisos.visitaTerminada(idCita);  // nunca lanza (P2-2)
  if (nuevoEstado === 'Cancelada') await avisos.citaCancelada(idCita, user.rol, cancelaEquipo ? extra.nota : null);
  if (inasistencia) await avisos.citaNoAtendida(idCita, inasistencia.motivo);
  await devoluciones.despuesDeSolicitar(devolucion);
  if (nuevoEstado !== 'Cancelada' && nuevoEstado !== 'No atendida') return fila;
  // Lo que ocurrió con el cobro/uso, para que el cliente lo vea de inmediato.
  let dev = devolucion ? await devoluciones.deCita({ query }, idCita) : null;
  if (dev && user.rol === 'Cliente') {
    const { id_devolucion, estado, metodo, monto, fecha_solicitud, fecha_proceso } = dev;
    dev = { id_devolucion, estado, metodo, monto, fecha_solicitud, fecha_proceso };
  }
  const consume = consumeUso({ ...fila, estado: nuevoEstado, excepcion_devolucion: false });
  const resp = {
    ...fila, devolucion: dev,
    plan_uso_devuelto: cita.id_suscripcion != null && !consume,
    plan_uso_descontado: cita.id_suscripcion != null && consume,
  };
  if (inasistencia?.motivo === 'Profesional no asistió' && cita.id_suscripcion != null) {
    resp.plan_requiere_extension = await planVencido(cita.id_suscripcion);
    if (resp.plan_requiere_extension) await avisos.planVencidoConUsoDevuelto(idCita);
  }
  return resp;
}

async function planVencido(idSuscripcion) {
  const r = await query('SELECT estado, fecha_fin FROM suscripcion WHERE id_suscripcion = $1', [idSuscripcion]);
  const s = r.rows[0];
  return !!s && (s.estado === 'Vencida' || s.fecha_fin < ahoraNegocio().fecha) && await pagadoEnModo({ query }, idSuscripcion);
}

/**
 * Solo el administrador. Sobre una cita ya «No atendida»: corrige el motivo (p. ej. el profesional sí faltó) o autoriza una
 * excepción que devuelve el dinero o el uso. Queda registrado quién, cuándo y por qué. Idempotente: repetirla no crea
 * una segunda devolución (id_pago único + cita bloqueada).
 */
export async function corregirNoAtendida(user, idCita, { motivo, excepcion, razon }) {
  if (!env.politicaNoAtendidaActiva) {
    throw AppError.negocio('POLITICA_NO_ATENDIDA_INACTIVA', 'La política de inasistencia aún no está activa');
  }
  const cita = await obtener(user, idCita);
  if (cita.estado !== 'No atendida') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Solo se corrige una visita marcada como no atendida');
  }
  const { devolucion } = await withTransaction(async (client) => {
    const v = (await client.query(
      'SELECT motivo_no_atendida, excepcion_devolucion FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];
    const yaDevolucion = await devoluciones.deCita(client, idCita);
    if (motivo === 'Cliente ausente' && v.motivo_no_atendida !== 'Cliente ausente' && (yaDevolucion || v.excepcion_devolucion)) {
      throw AppError.negocio('YA_DEVUELTA', 'Esta visita ya tiene una devolución o una excepción: no se puede volver a «Cliente ausente»');
    }
    if (motivo) {
      await client.query('UPDATE cita SET motivo_no_atendida = $2 WHERE id_cita = $1', [idCita, motivo]);
    }
    if (excepcion && !v.excepcion_devolucion) {
      await client.query(
        `UPDATE cita SET excepcion_devolucion = TRUE, excepcion_por = $2, excepcion_en = now(), excepcion_motivo = $3
          WHERE id_cita = $1`, [idCita, user.id, razon]);
    } else if (motivo && v.motivo_no_atendida !== motivo) {
      // Corrección de motivo: se deja la razón en la nota de la visita.
      await client.query(
        `UPDATE cita SET nota_no_atendida = left(COALESCE(nota_no_atendida || ' · ', '') || $2, 500) WHERE id_cita = $1`,
        [idCita, `Corregido por la administración: ${razon}`]);
    }
    const devuelve = excepcion || (motivo ?? v.motivo_no_atendida) === 'Profesional no asistió';
    const dev = devuelve
      ? await devoluciones.solicitarEnTransaccion(client, cita, {
        rol: user.rol, idUsuario: user.id, forzar: true,
        // Texto genérico: la razón detallada queda solo en cita.excepcion_motivo (visible solo al administrador).
        motivo: excepcion ? 'Excepción autorizada' : 'El profesional no asistió',
      })
      : null;
    // Finanzas: una excepción o un motivo corregido cambian lo que la visita produjo. Si ya se le pagó al profesional → 409 y
    // todo lo anterior se revierte.
    await registrarProduccion(client, idCita);
    return { devolucion: dev };
  });
  await devoluciones.despuesDeSolicitar(devolucion);
  const actual = await obtener(user, idCita);
  if (actual.plan?.requiere_extension) await avisos.planVencidoConUsoDevuelto(idCita);
  return actual;
}

/**
 * Solo el administrador: amplía la vigencia del plan de una cita (cuando hay que devolver un uso y el plan ya venció).
 * Queda registrado quién, cuándo y por qué en la suscripción.
 */
export async function extenderPlan(user, idCita, { fecha_fin: fechaFin, razon }) {
  const cita = await obtener(user, idCita);
  if (!cita.id_suscripcion) throw AppError.negocio('SIN_PLAN', 'Esta visita no usa un plan');
  const hoy = ahoraNegocio().fecha;
  if (fechaFin < hoy) throw AppError.negocio('FECHA_INVALIDA', 'La nueva vigencia no puede ser una fecha pasada');
  await withTransaction(async (client) => {
    const s = (await client.query(
      'SELECT estado, fecha_fin FROM suscripcion WHERE id_suscripcion = $1 FOR UPDATE', [cita.id_suscripcion])).rows[0];
    if (s.estado === 'Cancelada' || s.estado === 'Pendiente') {
      throw AppError.negocio('SUSCRIPCION_INVALIDA', 'Solo se amplía la vigencia de un plan que estuvo activo');
    }
    if (!await pagadoEnModo(client, cita.id_suscripcion)) {
      throw AppError.negocio('SUSCRIPCION_INVALIDA', 'Este plan se pagó en otro modo de pago: su vigencia no se puede ampliar ahora');
    }
    if (fechaFin <= String(s.fecha_fin).slice(0, 10)) {
      throw AppError.negocio('FECHA_INVALIDA', 'La nueva vigencia debe ser posterior a la actual');
    }
    await client.query(
      `UPDATE suscripcion SET fecha_fin = $2, estado = 'Activa', extension_por = $3, extension_en = now(), extension_motivo = $4
        WHERE id_suscripcion = $1`, [cita.id_suscripcion, fechaFin, user.id, razon]);
  });
  return obtener(user, idCita);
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
  // Atado al profesional y al estado con los que se autorizó: si la visita cambió de manos mientras tanto, no se toca.
  const fijado = await query(
    `UPDATE cita SET en_camino_desde = now(), llegada_estimada = now() + make_interval(mins => $2)
      WHERE id_cita = $1 AND id_personal = $3 AND estado = 'Confirmada' RETURNING id_cita`,
    [idCita, minutos, cita.id_personal],
  );
  if (fijado.rowCount === 0) throw AppError.noEncontrado('Cita no encontrada');
  await avisos.citaEnCamino(idCita); // una sola vez por cita; repetir solo actualiza la estimación
  return obtener(user, idCita);
}

/**
 * El profesional avisa a la administración que no podrá atender una visita (P2-3). NO cambia el estado de la cita ni avisa
 * al cliente: guarda el motivo y el instante, y la administración decide (cambiar de profesional o cancelar). Una sola vez
 * por visita: un segundo toque (doble clic) recibe 409 sin duplicar el correo.
 */
export async function noPuedoAtender(user, idCita, { motivo }) {
  const cita = await obtener(user, idCita); // 404 si la visita no es de este profesional
  if (!['Programada', 'Confirmada'].includes(cita.estado)) {
    throw AppError.negocio('ESTADO_INVALIDO', `Una visita ${cita.estado.toLowerCase()} ya no se puede declinar`);
  }
  // Avisar sirve para que la administración reasigne con tiempo: con la visita en marcha ya no hay nada que reasignar.
  if (visitaYaEmpezo(cita.fecha, cita.hora_inicio)) {
    throw AppError.negocio('CITA_YA_INICIADA',
      'La visita ya empezó: ya no se puede avisar desde la app que no podrás atenderla. Habla directamente con la administración');
  }
  // Condicional y atómico: dos solicitudes simultáneas no pueden registrar dos avisos, y el aviso solo se guarda mientras la
  // visita siga siendo de este profesional (si la administración se la pasó a otro mientras tanto, para él ya no existe).
  const r = await query(
    `UPDATE cita SET no_puede_motivo = $2, no_puede_en = now()
      WHERE id_cita = $1 AND id_personal = $3 AND estado IN ('Programada','Confirmada') AND no_puede_en IS NULL
      RETURNING id_cita, no_puede_en`,
    [idCita, motivo, cita.id_personal]);
  if (r.rowCount === 0) {
    const vigente = (await query('SELECT id_personal, estado, no_puede_en FROM cita WHERE id_cita = $1', [idCita])).rows[0];
    if (!vigente || vigente.id_personal !== cita.id_personal) throw AppError.noEncontrado('Cita no encontrada');
    if (!['Programada', 'Confirmada'].includes(vigente.estado)) {
      throw AppError.negocio('ESTADO_INVALIDO', `Una visita ${vigente.estado.toLowerCase()} ya no se puede declinar`);
    }
    throw new AppError('YA_AVISADO', 409, 'Ya avisaste a la administración que no puedes atender esta visita');
  }
  await avisos.profesionalNoPuede(idCita, motivo, r.rows[0].no_puede_en); // nunca lanza
  return obtener(user, idCita);
}

/**
 * Retira el aviso «no puedo atenderla» sin tocar nada más: la visita sigue con el mismo profesional y en el mismo estado, y no se
 * escribe al cliente (nunca se enteró del aviso). Lo hace el profesional asignado («Sí puedo atenderla») o la administración
 * («Retirar aviso»), solo con un aviso activo, la visita Programada o Confirmada y sin haber empezado. Confirmar la visita ya
 * retiraba el aviso, pero una visita Confirmada no tenía cómo: este es el camino para ella. Un aviso posterior es otro aviso (su
 * «ocurrencia» es su instante) y vuelve a llegarle a la administración. Atómico: dos solicitudes a la vez, una gana y la otra
 * recibe 409 SIN_AVISO.
 */
export async function retirarAvisoNoPuedo(user, idCita) {
  const cita = await obtener(user, idCita); // 404 si la visita no es de este profesional
  if (!['Programada', 'Confirmada'].includes(cita.estado)) {
    throw AppError.negocio('ESTADO_INVALIDO', `Una visita ${cita.estado.toLowerCase()} ya no tiene aviso que retirar`);
  }
  if (visitaYaEmpezo(cita.fecha, cita.hora_inicio)) {
    throw AppError.negocio('CITA_YA_INICIADA',
      'La visita ya empezó: ya no se puede retirar el aviso desde la app. Habla directamente con la administración');
  }
  // Atado al profesional y al estado con los que se autorizó: si la visita cambió de manos mientras tanto, su aviso ya se limpió.
  const r = await query(
    `UPDATE cita SET no_puede_motivo = NULL, no_puede_en = NULL
      WHERE id_cita = $1 AND id_personal = $2 AND estado IN ('Programada','Confirmada') AND no_puede_en IS NOT NULL
      RETURNING id_cita`,
    [idCita, cita.id_personal]);
  if (r.rowCount === 0) {
    const vigente = (await query('SELECT id_personal, estado FROM cita WHERE id_cita = $1', [idCita])).rows[0];
    if (!vigente || (user.rol === 'Personal' && vigente.id_personal !== cita.id_personal)) throw AppError.noEncontrado('Cita no encontrada');
    if (!['Programada', 'Confirmada'].includes(vigente.estado)) {
      throw AppError.negocio('ESTADO_INVALIDO', `Una visita ${vigente.estado.toLowerCase()} ya no tiene aviso que retirar`);
    }
    throw new AppError('SIN_AVISO', 409, 'Esta visita no tiene un aviso activo de «no puedo atenderla»');
  }
  return obtener(user, idCita);
}

/** Profesionales que podrían tomar esta cita: asignables, del cargo que exige el servicio y libres a esa hora (traslado incluido). */
async function candidatosParaCita(db, cita, servicio) {
  const fecha = String(cita.fecha).slice(0, 10);
  const ini = aMinutos(String(cita.hora_inicio).slice(0, 5));
  const fin = aMinutos(String(cita.hora_fin).slice(0, 5));
  const elegibles = (await db.query(
    `SELECT p.id_personal, p.nombres || ' ' || p.apellidos AS nombre, p.cargo FROM personal p
      WHERE ${personalAsignableSql('p')} AND ($1::text IS NULL OR p.cargo = $1) AND p.id_personal <> $2
      ORDER BY p.nombres, p.apellidos, p.id_personal`,
    [cargoRequerido(servicio), cita.id_personal])).rows;
  const ocupadas = await citasOcupadas(db, { fecha, excluirCita: cita.id_cita });
  return elegibles.filter((p) => !hayChoque(ini, fin, ocupadas.filter((c) => c.id_personal === p.id_personal)));
}

/** Con la visita en marcha (o ya pasada) no se le cambia el profesional: ya no hay a quién reasignar con tiempo. */
function exigirVisitaSinEmpezar(cita) {
  if (visitaYaEmpezo(cita.fecha, cita.hora_inicio)) {
    throw AppError.negocio('CITA_YA_INICIADA', 'La visita ya empezó: ya no se le puede cambiar el profesional');
  }
}

const SQL_SERVICIO_DE_CITA =`SELECT s.requiere_veterinario, s.categoria FROM cita c JOIN servicio s ON s.id_servicio = c.id_servicio WHERE c.id_cita = $1`;

/** Opciones para «Cambiar profesional» (solo administrador). */
export async function profesionalesParaCambio(user, idCita) {
  const cita = await obtener(user, idCita);
  if (!['Programada', 'Confirmada'].includes(cita.estado)) {
    throw AppError.negocio('CITA_NO_REASIGNABLE', `A una cita ${cita.estado.toLowerCase()} no se le cambia el profesional`);
  }
  exigirVisitaSinEmpezar(cita);
  const servicio = (await query(SQL_SERVICIO_DE_CITA, [idCita])).rows[0];
  return candidatosParaCita({ query }, cita, servicio);
}

/**
 * Cambia al profesional de una cita Programada o Confirmada, en la misma fecha y hora (solo administrador, P2-4). El nuevo
 * debe ser asignable, del cargo que exige el servicio y estar libre (traslado incluido). La visita vuelve a «Programada»:
 * el nuevo profesional debe confirmarla. Se avisa al cliente, al nuevo profesional y al anterior.
 */
export async function cambiarProfesional(user, idCita, idPersonal) {
  const cita = await obtener(user, idCita);
  if (!['Programada', 'Confirmada'].includes(cita.estado)) {
    throw AppError.negocio('CITA_NO_REASIGNABLE', `A una cita ${cita.estado.toLowerCase()} no se le cambia el profesional`);
  }
  exigirVisitaSinEmpezar(cita);
  if (cita.id_personal === idPersonal) {
    throw AppError.negocio('PROFESIONAL_SIN_CAMBIOS', 'Esa visita ya la atiende ese profesional');
  }
  const servicio = (await query(SQL_SERVICIO_DE_CITA, [idCita])).rows[0];
  const fecha = String(cita.fecha).slice(0, 10);
  const previo = await withTransaction(async (client) => {
    await bloquearAgendaDelDia(client, fecha); // serializa a quienes toman horarios ese día
    const vigente = (await client.query('SELECT estado, id_personal, fecha, hora_inicio, hora_fin FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];
    if (!['Programada', 'Confirmada'].includes(vigente.estado)) {
      throw AppError.negocio('CITA_NO_REASIGNABLE', `A una cita ${vigente.estado.toLowerCase()} no se le cambia el profesional`);
    }
    // Otra solicitud pudo mover la cita entre la lectura y el bloqueo: los horarios de abajo serían de otro día u hora.
    if (String(vigente.fecha).slice(0, 10) !== fecha || String(vigente.hora_inicio).slice(0, 5) !== String(cita.hora_inicio).slice(0, 5)) {
      throw AppError.negocio('CITA_MODIFICADA', 'La cita cambió mientras la revisabas. Ábrela de nuevo e inténtalo otra vez');
    }
    if (vigente.id_personal === idPersonal) {
      throw AppError.negocio('PROFESIONAL_SIN_CAMBIOS', 'Esa visita ya la atiende ese profesional');
    }
    await exigirSinFormulaVigente(client, idCita, 'no se le puede cambiar el profesional');
    const libres = await candidatosParaCita(client, { ...cita, id_personal: vigente.id_personal }, servicio);
    if (!libres.some((p) => p.id_personal === idPersonal)) {
      throw AppError.negocio('PROFESIONAL_NO_DISPONIBLE',
        'Ese profesional no puede tomar la visita: no está habilitado, no tiene el cargo que exige el servicio o tiene otra visita muy cerca de ese horario');
    }
    const anterior = (await client.query(`SELECT nombres || ' ' || apellidos AS nombre FROM personal WHERE id_personal = $1`, [vigente.id_personal])).rows[0];
    await client.query(
      `UPDATE cita SET id_personal = $2, estado = 'Programada', en_camino_desde = NULL, llegada_estimada = NULL,
              no_puede_motivo = NULL, no_puede_en = NULL
        WHERE id_cita = $1`, [idCita, idPersonal]);
    // Lo que el profesional anterior generó (confirmación, «en camino») no vale para el nuevo.
    await client.query(
      `DELETE FROM notificacion_enviada WHERE id_entidad = $1
        AND tipo IN ('cita_confirmada','cita_en_camino','cita_en_camino_personal','profesional_no_puede')`, [idCita]);
    return { idPersonalAnterior: vigente.id_personal, nombreAnterior: anterior?.nombre ?? null };
  });
  await avisos.profesionalCambiado(idCita, previo); // nunca lanza
  return obtener(user, idCita);
}

/** La administración gestiona la visita: no recibe la valoración clínica (spec 14). */
function sinClinicoParaAdmin(user, tratamiento) {
  if (!tratamiento || user.rol !== 'Administrador') return tratamiento ?? null;
  const { motivo: _m, temperatura_c: _t, hallazgos: _h, diagnostico: _d, ...resto } = tratamiento;
  return resto;
}

/** Registra el tratamiento de una cita Realizada (Personal asignado o Administrador). */
export async function registrarTratamiento(user, idCita, data) {
  const cita = await obtener(user, idCita);
  if (cita.estado !== 'Realizada') {
    throw AppError.negocio('ESTADO_INVALIDO', 'Solo se registra tratamiento en citas Realizadas');
  }
  if (data.proximo_control && data.proximo_control <= String(cita.fecha).slice(0, 10)) {
    throw AppError.validation('Revisa los datos ingresados', [{
      campo: 'proximo_control', etiqueta: 'Próximo control', mensaje: 'Debe ser posterior a la fecha de la visita',
    }]);
  }
  // El peso medido en la atención también pasa a ser el peso actual de la mascota.
  // La valoración clínica y los exámenes son del médico veterinario asignado: ni el estilista ni la administración.
  const conClinico = ['motivo', 'temperatura_c', 'hallazgos', 'diagnostico'].some((k) => data[k] != null) || !!data.examenes?.length;
  if (conClinico && !(user.rol === 'Personal' && cita.personal.cargo === VETERINARIO)) {
    throw AppError.sinPermiso('La valoración clínica y los exámenes los registra un médico veterinario');
  }
  const valores = [idCita, data.tipo_tratamiento, data.descripcion, data.medicamentos ?? null,
    data.dosis ?? null, data.recomendaciones ?? null, data.proximo_control ?? null,
    data.peso_kg ?? null, data.motivo ?? null, data.temperatura_c ?? null, data.hallazgos ?? null, data.diagnostico ?? null];
  return withTransaction(async (client) => {
    await client.query('SELECT 1 FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita]);
    // Si la respuesta se perdió y se reenvía lo mismo, no queda dos veces en la historia.
    const igual = await client.query(
      `SELECT * FROM tratamiento
        WHERE id_cita = $1 AND tipo_tratamiento = $2 AND descripcion = $3
          AND medicamentos IS NOT DISTINCT FROM $4 AND dosis IS NOT DISTINCT FROM $5 AND recomendaciones IS NOT DISTINCT FROM $6
          AND proximo_control IS NOT DISTINCT FROM $7::date AND peso_kg IS NOT DISTINCT FROM $8::numeric
          AND motivo IS NOT DISTINCT FROM $9 AND temperatura_c IS NOT DISTINCT FROM $10::numeric
          AND hallazgos IS NOT DISTINCT FROM $11 AND diagnostico IS NOT DISTINCT FROM $12
        LIMIT 1`, valores);
    const r = igual.rowCount ? igual : await client.query(
      `INSERT INTO tratamiento
         (id_cita, tipo_tratamiento, descripcion, medicamentos, dosis, recomendaciones,
          proximo_control, peso_kg, motivo, temperatura_c, hallazgos, diagnostico)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, valores);
    for (const x of data.examenes ?? []) {
      await client.query(
        `INSERT INTO examen_solicitado (id_cita, id_mascota, nombre, nota)
         SELECT $1, $2, $3::varchar, $4::varchar
          WHERE NOT EXISTS (SELECT 1 FROM examen_solicitado WHERE id_cita = $1 AND nombre = $3::varchar AND estado <> 'anulado')`,
        [idCita, cita.id_mascota, x.nombre, x.nota ?? null]);
    }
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
 * profesional elegible con menos citas ese día (empate: menor id_personal). No ofrece cupos con menos de
 * `CITA_ANTELACION_MIN` minutos de antelación (salvo al administrador) ni los que dejarían menos de `CITA_TRASLADO_MIN`
 * minutos entre dos visitas del mismo profesional.
 */
export async function disponibilidad(user, { id_servicio, fecha, excluir_cita: excluirCita = 0 }) {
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
    `SELECT p.id_personal, p.nombres || ' ' || p.apellidos AS nombre FROM personal p
      WHERE ${personalAsignableSql('p')} AND ($1::text IS NULL OR p.cargo = $1)
      ORDER BY p.id_personal`,
    [cargoRequerido(servicio)],
  )).rows;

  const ocupadas = await citasOcupadas({ query }, { fecha, excluirCita });

  const motivoDia = motivoSinAtencion(fecha); // festivo: sin horarios
  const carga = new Map(elegibles.map((p) => [p.id_personal, 0]));
  ocupadas.forEach((c) => { if (carga.has(c.id_personal)) carga.set(c.id_personal, carga.get(c.id_personal) + 1); });

  const ahora = ahoraNegocio();
  const esHoy = fecha === ahora.fecha;
  const horarios = [];
  for (let ini = JORNADA_INICIO; !motivoDia && ini + servicio.duracion_min <= JORNADA_FIN; ini += PASO_MIN) {
    if (esHoy && ini <= ahora.minutos) continue;
    // Con menos de la anticipación mínima el cupo no se ofrece (el administrador sí lo ve: urgencias).
    if (user.rol !== 'Administrador' && minutosHastaInicio(fecha, aHHMM(ini)) < env.citaAntelacionMin) continue;
    const fin = ini + servicio.duracion_min;
    const libres = elegibles.filter((p) => !hayChoque(ini, fin, ocupadas.filter((c) => c.id_personal === p.id_personal)));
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
