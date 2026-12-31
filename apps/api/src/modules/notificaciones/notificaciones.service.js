// Avisos por correo respetando las preferencias del Perfil (spec: features/09-notificaciones.md).
//  - Inmediatos (cita programada, cancelada, "en camino"): se llaman desde el módulo de citas.
//  - Programados (recordatorios de cita, controles y vacunas): los procesa procesarRecordatorios(),
//    que dispara un cron externo (ver routes) o `npm run recordatorios`.
// Idempotencia: cada aviso se "reclama" en notificacion_enviada (UNIQUE) ANTES de enviarse; si
// el envío falla, la reclamación se libera para reintentar. Nada de esto lanza hacia el flujo
// principal: un fallo de correo nunca rompe agendar, cancelar o avisar que vas en camino.
import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { enviarCorreo } from '../../mail/transporte.js';
import { logSecurityEvent } from '../../utils/logger.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import * as plantillas from '../../mail/plantillas-notificaciones.js';
import { direccionCliente } from '../../mail/soporte.js';
import { CATEGORIAS, TIPOS_DATOS } from '../ayuda/ayuda.schema.js';
import { liberarReservasVencidas } from '../citas/retencion.js';
import { conciliarAnulaciones } from '../devoluciones/devoluciones.service.js';

const ZONA = "'America/Bogota'";
const enlace = (ruta) => `${env.appUrl}${ruta}`;
const HORA_MIN_SALUD = 7 * 60;   // los avisos de salud no se envían de madrugada ni de noche
const HORA_MAX_SALUD = 20 * 60;

/** Reclama el aviso; false si ya se había enviado (o lo reclamó otra ejecución). */
async function reclamar(idUsuario, tipo, idEntidad, ocurrencia) {
  const r = await query(
    `INSERT INTO notificacion_enviada (id_usuario, tipo, id_entidad, ocurrencia)
     VALUES ($1,$2,$3,$4) ON CONFLICT ON CONSTRAINT uq_notificacion_enviada DO NOTHING
     RETURNING id_notificacion`,
    [idUsuario, tipo, idEntidad, ocurrencia],
  );
  return r.rowCount === 1;
}

const liberar = (idUsuario, tipo, idEntidad, ocurrencia) => query(
  'DELETE FROM notificacion_enviada WHERE id_usuario=$1 AND tipo=$2 AND id_entidad=$3 AND ocurrencia=$4',
  [idUsuario, tipo, idEntidad, ocurrencia],
);

/**
 * Envía una sola vez. Devuelve 'enviado' | 'repetido' | 'fallido'. Nunca lanza.
 * `compone` se invoca solo si se reclamó el aviso.
 */
async function enviarUnaVez({ idUsuario, correo, tipo, idEntidad, ocurrencia = '1', compone }) {
  try {
    if (!(await reclamar(idUsuario, tipo, idEntidad, ocurrencia))) return 'repetido';
    let ok = false;
    try {
      ok = await enviarCorreo(correo, compone());
    } finally {
      if (!ok) await liberar(idUsuario, tipo, idEntidad, ocurrencia).catch(() => {});
    }
    return ok ? 'enviado' : 'fallido';
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo, idEntidad, error: err.code ?? err.message });
    return 'fallido';
  }
}

// ── Datos de una cita con cliente, profesional y preferencias ────────────────────────────

const SQL_CITA = `
  SELECT c.id_cita, to_char(c.fecha,'YYYY-MM-DD') AS fecha, to_char(c.hora_inicio,'HH24:MI') AS hora,
         c.direccion_atencion AS direccion, c.llegada_estimada, c.estado, c.fecha_creacion,
         m.nombre AS mascota, s.nombre AS servicio,
         p.nombres AS p_nombres, p.apellidos AS p_apellidos, p.cargo AS p_cargo,
         p.correo AS p_correo, p.id_usuario AS p_id_usuario,
         COALESCE(pp.correo_agenda, TRUE) AS p_quiere,
         u.id_usuario AS u_id, u.nombres AS u_nombres, u.correo AS u_correo,
         (u.estado = 'Activo' AND u.correo_verificado) AS u_activo,
         COALESCE(up.correo_recordatorio_cita, TRUE) AS u_quiere
    FROM cita c
    JOIN mascota m  ON m.id_mascota = c.id_mascota
    JOIN usuario u  ON u.id_usuario = m.id_usuario
    JOIN servicio s ON s.id_servicio = c.id_servicio
    JOIN personal p ON p.id_personal = c.id_personal
    LEFT JOIN usuario_preferencias up ON up.id_usuario = u.id_usuario
    LEFT JOIN usuario_preferencias pp ON pp.id_usuario = p.id_usuario
   WHERE c.id_cita = $1`;

/**
 * Último instante en que el cliente puede cancelar desde la app: «el sábado, 2 de enero de 2027 a las 2:00 p. m.».
 * En un correo va SIEMPRE con la fecha: quien lo lee puede abrirlo otro día, así que «hoy» o la hora sola engañarían.
 */
function limiteCancelacion(fecha, hora) {
  const limite = new Date(Date.parse(`${fecha}T${hora}:00-05:00`) - env.citaCancelarAntelacionMin * 60000);
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(limite);
  return `el ${plantillas.fechaLarga(dia).toLowerCase()} a las ${plantillas.horaBogota(limite)}`;
}
/** Reservó con menos de una hora de margen sobre el límite para cancelar. */
const pocoMargenParaCancelar = (c) =>
  Date.parse(`${c.fecha}T${c.hora}:00-05:00`) - new Date(c.fecha_creacion).getTime() < (env.citaCancelarAntelacionMin + 60) * 60000;

const datosCita = (c) => ({
  mascota: c.mascota, servicio: c.servicio, fecha: c.fecha, hora: c.hora, direccion: c.direccion,
});
const gestionCliente = () => enlace('/cliente/perfil');
const gestionPersonal = () => enlace('/personal/perfil');
const nombreCompleto = (c) => `${c.p_nombres} ${c.p_apellidos}`.trim();

/** Aviso al cliente (si quiere recibirlos) y, opcionalmente, al profesional (si tiene cuenta y quiere). */
async function avisarCita(idCita, { tipo, ocurrencia = '1', cliente, personal, ignorarPreferenciaCliente = false }) {
  try {
    const r = await query(SQL_CITA, [idCita]);
    const c = r.rows[0];
    if (!c) return;
    const hechos = [];
    if (cliente && c.u_activo && (c.u_quiere || ignorarPreferenciaCliente)) {
      hechos.push(enviarUnaVez({
        idUsuario: c.u_id, correo: c.u_correo, tipo, idEntidad: idCita, ocurrencia,
        compone: () => cliente(c),
      }));
    }
    if (personal && c.p_id_usuario && c.p_quiere) {
      hechos.push(enviarUnaVez({
        idUsuario: c.p_id_usuario, correo: c.p_correo, tipo: `${tipo}_personal`, idEntidad: idCita, ocurrencia,
        compone: () => personal(c),
      }));
    }
    await Promise.all(hechos);
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo, idEntidad: idCita, error: err.code ?? err.message });
  }
}

/** Cita recién programada: confirmación al cliente y aviso de asignación al profesional. */
export const citaProgramada = (idCita) => avisarCita(idCita, {
  tipo: 'cita_programada',
  cliente: (c) => plantillas.citaProgramada({
    nombres: c.u_nombres, ...datosCita(c), profesional: nombreCompleto(c),
    limite: limiteCancelacion(c.fecha, c.hora), pocoMargen: pocoMargenParaCancelar(c),
    espera: env.politicaNoAtendidaActiva ? env.citaNoAtendidaEsperaMin : 0,
    url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
  }),
  personal: (c) => plantillas.agendaNueva({
    nombres: c.p_nombres, ...datosCita(c),
    url: enlace(`/personal/citas/${c.id_cita}`), gestion: gestionPersonal(),
  }),
});

/** Cita cancelada: avisa a la otra parte (quien cancela ya lo sabe). `rol` = rol de quien canceló. */
export const citaCancelada = (idCita, rol, motivo = null) => avisarCita(idCita, {
  tipo: 'cita_cancelada',
  cliente: rol === 'Cliente' ? null : (c) => plantillas.citaCancelada({
    nombres: c.u_nombres, ...datosCita(c), motivo, url: enlace('/cliente/agendar'), gestion: gestionCliente(),
  }),
  personal: rol === 'Personal' ? null : (c) => plantillas.agendaCancelada({
    nombres: c.p_nombres, ...datosCita(c), url: enlace('/personal'), gestion: gestionPersonal(),
  }),
});

/**
 * Cita reprogramada (Cliente o Administrador). Avisa a la otra parte: si reprograma el cliente,
 * al profesional; si el administrador, a ambos. Un cambio de horario hecho por el equipo es
 * transaccional (cambia cuándo llega alguien a la casa), así que al cliente le llega aunque haya
 * desactivado los recordatorios de cita. Si el profesional cambió, el anterior recibe el aviso de
 * que su horario quedó libre. `previo` = { fecha, hora, idPersonalAnterior }.
 */
export async function citaReprogramada(idCita, rol, previo) {
  const anterior = { fecha: previo.fecha, hora: previo.hora };
  const ocurrencia = 'nuevo';
  await avisarCita(idCita, {
    tipo: 'cita_reprogramada', ocurrencia,
    ignorarPreferenciaCliente: true,
    cliente: rol === 'Cliente' ? null : (c) => plantillas.citaReprogramada({
      nombres: c.u_nombres, ...datosCita(c), anterior, profesional: nombreCompleto(c),
      url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
    }),
    personal: (c) => plantillas.agendaReprogramada({
      nombres: c.p_nombres, ...datosCita(c), anterior,
      url: enlace(`/personal/citas/${c.id_cita}`), gestion: gestionPersonal(),
    }),
  });
  if (!previo.idPersonalAnterior) return;
  try {
    const r = await query(
      `SELECT p.nombres, p.correo, p.id_usuario, COALESCE(pp.correo_agenda, TRUE) AS quiere
         FROM personal p LEFT JOIN usuario_preferencias pp ON pp.id_usuario = p.id_usuario
        WHERE p.id_personal = $1`, [previo.idPersonalAnterior]);
    const p = r.rows[0];
    const c = (await query(SQL_CITA, [idCita])).rows[0];
    if (!p?.id_usuario || !p.quiere || !c) return;
    await enviarUnaVez({
      idUsuario: p.id_usuario, correo: p.correo, tipo: 'cita_reprogramada_liberada', idEntidad: idCita, ocurrencia,
      compone: () => plantillas.agendaCancelada({
        nombres: p.nombres, ...datosCita({ ...c, fecha: previo.fecha, hora: previo.hora }),
        url: enlace('/personal'), gestion: gestionPersonal(),
      }),
    });
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo: 'cita_reprogramada_liberada', idEntidad: idCita, error: err.code ?? err.message });
  }
}

/**
 * La visita quedó «No atendida». Aviso TRANSACCIONAL al cliente (cambia lo que pasa con su dinero o su plan): se envía
 * aunque haya desactivado los recordatorios. Una sola vez por cita.
 */
export async function citaNoAtendida(idCita, motivo) {
  const conPlan = (await query('SELECT id_suscripcion FROM cita WHERE id_cita = $1', [idCita]).catch(() => ({ rows: [] }))).rows[0]?.id_suscripcion != null;
  return avisarCita(idCita, {
    tipo: 'cita_no_atendida', ignorarPreferenciaCliente: true,
    cliente: (c) => plantillas.citaNoAtendida({
      nombres: c.u_nombres, ...datosCita(c), motivo, conPlan, espera: env.citaNoAtendidaEsperaMin,
      url: enlace(`/cliente/citas/${c.id_cita}`),
    }),
  });
}

/** Hay que ampliar un plan vencido para que un uso devuelto sirva: avisa al correo de administración, si está configurado. */
export async function planVencidoConUsoDevuelto(idCita) {
  if (!env.adminAvisosCorreo) return;
  try {
    const c = (await query(SQL_CITA, [idCita])).rows[0];
    // La tabla de envíos exige un usuario: se reclama con el primer administrador (una sola vez por cita).
    const admin = (await query(`SELECT id_usuario FROM usuario WHERE rol = 'Administrador' ORDER BY id_usuario LIMIT 1`)).rows[0];
    if (!c || !admin) return;
    await enviarUnaVez({
      idUsuario: admin.id_usuario, correo: env.adminAvisosCorreo, tipo: 'plan_vencido_uso_devuelto', idEntidad: idCita,
      compone: () => plantillas.planVencidoUsoDevuelto({ ...datosCita(c), url: enlace(`/admin/citas/${idCita}`) }),
    });
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo: 'plan_vencido_uso_devuelto', idEntidad: idCita, error: err.code ?? err.message });
  }
}

/** El profesional marcó "en camino": una sola vez por cita (repetir solo actualiza la estimación). */
export const citaEnCamino = (idCita) => avisarCita(idCita, {
  tipo: 'cita_en_camino',
  cliente: (c) => plantillas.enCamino({
    nombres: c.u_nombres, profesional: c.p_nombres, cargo: c.p_cargo,
    llegada: c.llegada_estimada ? plantillas.horaBogota(new Date(c.llegada_estimada)) : 'pronto',
    direccion: c.direccion, mascota: c.mascota, servicio: c.servicio,
    url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
  }),
});

/** El profesional confirmó la visita (el pago o el plan la dejaron «Programada»). Una vez por confirmación: reprogramar o cambiar de profesional libera el aviso. */
export const citaConfirmada = (idCita) => avisarCita(idCita, {
  tipo: 'cita_confirmada',
  cliente: (c) => plantillas.citaConfirmada({
    nombres: c.u_nombres, ...datosCita(c), profesional: nombreCompleto(c),
    url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
  }),
});

/** La visita quedó «Realizada»: resumen e invitación a calificar. Una sola vez por cita. */
export const visitaTerminada = (idCita) => avisarCita(idCita, {
  tipo: 'cita_realizada',
  cliente: (c) => plantillas.visitaTerminada({
    nombres: c.u_nombres, ...datosCita(c), profesional: nombreCompleto(c),
    url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
  }),
});

/**
 * Un profesional avisó que no podrá atender: correo a la administración (si hay uno configurado). El cliente NO se entera
 * hasta que el administrador decida (cambiar de profesional o cancelar). Un correo por AVISO: `avisadoEn` es el instante en
 * que se registró (cita.no_puede_en) y es la «ocurrencia» de la reclamación. Así un aviso nuevo de la misma cita (tras una
 * reasignación, una reprogramación o una confirmación que retiró el anterior) llega, y repetir el MISMO aviso no lo duplica.
 */
export async function profesionalNoPuede(idCita, motivo, avisadoEn) {
  if (!env.adminAvisosCorreo) return;
  try {
    const c = (await query(SQL_CITA, [idCita])).rows[0];
    // La tabla de envíos exige un usuario: se reclama con el primer administrador.
    const admin = (await query(`SELECT id_usuario FROM usuario WHERE rol = 'Administrador' ORDER BY id_usuario LIMIT 1`)).rows[0];
    if (!c || !admin) return;
    await enviarUnaVez({
      idUsuario: admin.id_usuario, correo: env.adminAvisosCorreo, tipo: 'profesional_no_puede', idEntidad: idCita,
      ocurrencia: String(new Date(avisadoEn).getTime()),
      compone: () => plantillas.profesionalNoPuede({
        ...datosCita(c), profesional: nombreCompleto(c), motivo, url: enlace(`/admin/citas/${idCita}`),
      }),
    });
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo: 'profesional_no_puede', idEntidad: idCita, error: err.code ?? err.message });
  }
}

/**
 * La administración cambió al profesional de una visita. Cambia quién llega a la casa: al cliente le llega aunque haya
 * desactivado los recordatorios; el nuevo profesional recibe la visita en su agenda y el anterior, que su horario quedó libre.
 * `previo` = { idPersonalAnterior, nombreAnterior }.
 */
export async function profesionalCambiado(idCita, previo) {
  const ocurrencia = String(Date.now());
  await avisarCita(idCita, {
    tipo: 'cita_profesional_cambiado', ocurrencia, ignorarPreferenciaCliente: true,
    cliente: (c) => plantillas.profesionalCambiado({
      nombres: c.u_nombres, ...datosCita(c), profesional: nombreCompleto(c), anterior: previo.nombreAnterior,
      url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
    }),
    personal: (c) => plantillas.agendaNueva({
      nombres: c.p_nombres, ...datosCita(c),
      url: enlace(`/personal/citas/${c.id_cita}`), gestion: gestionPersonal(),
    }),
  });
  if (!previo.idPersonalAnterior) return;
  try {
    const r = await query(
      `SELECT p.nombres, p.correo, p.id_usuario, COALESCE(pp.correo_agenda, TRUE) AS quiere
         FROM personal p LEFT JOIN usuario_preferencias pp ON pp.id_usuario = p.id_usuario
        WHERE p.id_personal = $1`, [previo.idPersonalAnterior]);
    const p = r.rows[0];
    const c = (await query(SQL_CITA, [idCita])).rows[0];
    if (!p?.id_usuario || !p.quiere || !c) return;
    await enviarUnaVez({
      idUsuario: p.id_usuario, correo: p.correo, tipo: 'cita_profesional_liberada', idEntidad: idCita, ocurrencia,
      compone: () => plantillas.agendaCancelada({
        nombres: p.nombres, ...datosCita(c), url: enlace('/personal'), gestion: gestionPersonal(),
      }),
    });
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo: 'cita_profesional_liberada', idEntidad: idCita, error: err.code ?? err.message });
  }
}

// ── Recordatorios programados ────────────────────────────────────────────────────────────

const INICIO_CITA = `((c.fecha + c.hora_inicio) AT TIME ZONE ${ZONA})`;

/**
 * Recordatorios de cita. Ventanas tolerantes a un cron retrasado: el de 24 h sale mientras falten
 * entre 3 h y 24 h; el de 2 h, mientras falten entre 0 y 2 h. Solo si la cita se creó antes de la
 * ventana (si se agendó con poca anticipación, la confirmación ya cumple ese papel).
 */
async function recordatoriosCita({ ahora, limite, etiqueta, desdeHoras, hastaHoras }) {
  const tipo = `cita_recordatorio_${etiqueta}`;
  const r = await query(
    `SELECT c.id_cita,
            to_char(c.fecha,'YYYY-MM-DD') || ' ' || to_char(c.hora_inicio,'HH24:MI') AS ocurrencia,
            u.id_usuario
       FROM cita c
       JOIN mascota m ON m.id_mascota = c.id_mascota
       JOIN usuario u ON u.id_usuario = m.id_usuario
       LEFT JOIN usuario_preferencias up ON up.id_usuario = u.id_usuario
      WHERE c.estado IN ('Programada','Confirmada')
        AND u.estado = 'Activo' AND u.correo_verificado AND COALESCE(up.correo_recordatorio_cita, TRUE)
        AND ${INICIO_CITA} >  $1::timestamptz + make_interval(hours => $2)
        AND ${INICIO_CITA} <= $1::timestamptz + make_interval(hours => $3)
        AND c.fecha_creacion <= ${INICIO_CITA} - make_interval(hours => $3)
        AND NOT EXISTS (SELECT 1 FROM notificacion_enviada n WHERE n.id_usuario = u.id_usuario
                         AND n.tipo = $4 AND n.id_entidad = c.id_cita
                         AND n.ocurrencia = to_char(c.fecha,'YYYY-MM-DD') || ' ' || to_char(c.hora_inicio,'HH24:MI'))
      ORDER BY ${INICIO_CITA}
      LIMIT $5`,
    [ahora, desdeHoras, hastaHoras, tipo, limite],
  );
  let enviados = 0;
  let fallidos = 0;
  for (const f of r.rows) {
    const c = (await query(SQL_CITA, [f.id_cita])).rows[0];
    const res = await enviarUnaVez({
      idUsuario: c.u_id, correo: c.u_correo, tipo, idEntidad: c.id_cita, ocurrencia: f.ocurrencia,
      compone: () => plantillas.recordatorioCita({
        nombres: c.u_nombres, cuando: etiqueta, ...datosCita(c), profesional: nombreCompleto(c),
        limite: limiteCancelacion(c.fecha, c.hora),
        url: enlace(`/cliente/citas/${c.id_cita}`), gestion: gestionCliente(),
      }),
    });
    if (res === 'enviado') enviados += 1;
    else if (res === 'fallido') fallidos += 1;
  }
  return { enviados, fallidos };
}

/** Controles y vacunas: 7 días antes (de 7 a 2), 1 día antes y el mismo día; solo el tratamiento más reciente de cada tipo. */
async function recordatoriosSalud({ ahora, limite }) {
  const { fecha: hoy, minutos } = ahoraNegocio(ahora);
  if (minutos < HORA_MIN_SALUD || minutos >= HORA_MAX_SALUD) return { enviados: 0, fallidos: 0, omitidos: 'fuera de horario' };
  const r = await query(
    `SELECT * FROM (
       SELECT t.id_tratamiento, t.tipo_tratamiento, t.medicamentos,
              to_char(t.proximo_control,'YYYY-MM-DD') AS proximo,
              (t.proximo_control - $1::date) AS dias,
              (t.tipo_tratamiento ~* 'vacun' OR s.nombre ~* 'vacun') AS es_vacuna,
              m.nombre AS mascota, u.id_usuario, u.nombres, u.correo,
              CASE WHEN t.proximo_control - $1::date = 0 THEN '0d'
                   WHEN t.proximo_control - $1::date = 1 THEN '1d' ELSE '7d' END
                || ':' || to_char(t.proximo_control,'YYYY-MM-DD') AS ocurrencia
         FROM tratamiento t
         JOIN cita c ON c.id_cita = t.id_cita
         JOIN servicio s ON s.id_servicio = c.id_servicio
         JOIN mascota m ON m.id_mascota = c.id_mascota
         JOIN usuario u ON u.id_usuario = m.id_usuario
         LEFT JOIN usuario_preferencias up ON up.id_usuario = u.id_usuario
        WHERE t.proximo_control BETWEEN $1::date AND $1::date + 7
          AND m.estado = 'Activa' AND u.estado = 'Activo' AND u.correo_verificado
          AND COALESCE(up.correo_control_salud, TRUE)
          AND NOT EXISTS (   -- un tratamiento posterior del mismo tipo reemplaza este próximo control
                SELECT 1 FROM tratamiento t2 JOIN cita c2 ON c2.id_cita = t2.id_cita
                 WHERE c2.id_mascota = c.id_mascota AND t2.id_tratamiento > t.id_tratamiento
                   AND lower(t2.tipo_tratamiento) = lower(t.tipo_tratamiento))
     ) x
      WHERE NOT EXISTS (SELECT 1 FROM notificacion_enviada n WHERE n.id_usuario = x.id_usuario
                         AND n.tipo = CASE WHEN x.es_vacuna THEN 'vacuna_recordatorio' ELSE 'control_recordatorio' END
                         AND n.id_entidad = x.id_tratamiento AND n.ocurrencia = x.ocurrencia)
      ORDER BY x.proximo, x.id_tratamiento
      LIMIT $2`,
    [hoy, limite],
  );
  let enviados = 0;
  let fallidos = 0;
  for (const f of r.rows) {
    const nombre = f.es_vacuna && !/vacun/i.test(f.tipo_tratamiento) ? (f.medicamentos || f.tipo_tratamiento) : f.tipo_tratamiento;
    const res = await enviarUnaVez({
      idUsuario: f.id_usuario, correo: f.correo,
      tipo: f.es_vacuna ? 'vacuna_recordatorio' : 'control_recordatorio',
      idEntidad: f.id_tratamiento, ocurrencia: f.ocurrencia,
      compone: () => plantillas.recordatorioSalud({
        nombres: f.nombres, mascota: f.mascota, esVacuna: f.es_vacuna, nombre,
        fecha: f.proximo, dias: f.dias, url: enlace('/cliente/agendar'), gestion: gestionCliente(),
      }),
    });
    if (res === 'enviado') enviados += 1;
    else if (res === 'fallido') fallidos += 1;
  }
  return { enviados, fallidos };
}

/**
 * Procesa todo lo que vence ahora, en lotes acotados (`limite` por tipo). Es idempotente: se
 * puede ejecutar cuantas veces se quiera. `ahora` se inyecta en las pruebas.
 */
export async function procesarRecordatorios({ ahora = new Date(), limite = 100 } = {}) {
  // Horarios de pagos que caducaron. Si falla, los recordatorios salen igual: queda en null y el workflow termina en rojo.
  let reservasLiberadas = null;
  try {
    reservasLiberadas = await liberarReservasVencidas();
  } catch (err) {
    logSecurityEvent('reservas_liberacion_fallida', { error: err.code ?? err.message });
  }
  const tope = Math.min(Math.max(Number(limite) || 100, 1), 500);
  const ctx = { ahora: ahora.toISOString(), limite: tope };
  const cita24h = await recordatoriosCita({ ...ctx, etiqueta: '24h', desdeHoras: 3, hastaHoras: 24 });
  const cita2h = await recordatoriosCita({ ...ctx, etiqueta: '2h', desdeHoras: 0, hastaHoras: 2 });
  const salud = await recordatoriosSalud({ ahora, limite: tope });
  // Devoluciones por tarjeta que Wompi ya anuló pero que el webhook no cerró (o que quedaron en proceso). Al final y con su propio
  // try/catch: si Wompi no responde, los recordatorios ya salieron y esta tarea sigue su curso.
  let devoluciones = null;
  try {
    devoluciones = await conciliarAnulaciones();
  } catch (err) {
    logSecurityEvent('devoluciones_conciliacion_fallida', { error: err.code ?? err.message });
  }
  return { ahora: ctx.ahora, cita24h, cita2h, salud, reservasLiberadas, devoluciones };
}

// ── Devoluciones (transaccionales: se envían siempre, sin depender de las preferencias del perfil) ──

async function avisarDevolucion(idDevolucion, tipo, compone) {
  try {
    const r = await query(
      `SELECT d.id_devolucion, d.monto, d.metodo, d.id_cita, u.id_usuario, u.nombres, u.correo,
              s.nombre AS servicio, m.nombre AS mascota,
              to_char(c.fecha,'YYYY-MM-DD') AS fecha, to_char(c.hora_inicio,'HH24:MI') AS hora
         FROM devolucion d JOIN cita c ON c.id_cita = d.id_cita
         JOIN mascota m ON m.id_mascota = c.id_mascota JOIN usuario u ON u.id_usuario = m.id_usuario
         JOIN servicio s ON s.id_servicio = c.id_servicio WHERE d.id_devolucion = $1`, [idDevolucion]);
    const d = r.rows[0];
    if (!d) return;
    await enviarUnaVez({
      idUsuario: d.id_usuario, correo: d.correo, tipo, idEntidad: idDevolucion,
      compone: () => compone({ ...d, url: enlace(`/cliente/citas/${d.id_cita}`) }),
    });
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo, idEntidad: idDevolucion, error: err.code ?? err.message });
  }
}

/** Se registró la devolución de una cita cancelada y pagada. */
export const devolucionSolicitada = (id) => avisarDevolucion(id, 'devolucion_solicitada',
  (d) => plantillas.devolucionSolicitada({ nombres: d.nombres, monto: d.monto, automatica: d.metodo === 'pasarela', servicio: d.servicio, mascota: d.mascota, fecha: d.fecha, hora: d.hora, url: d.url }));

/** La devolución se completó. */
export const devolucionProcesada = (id) => avisarDevolucion(id, 'devolucion_procesada',
  (d) => plantillas.devolucionProcesada({ nombres: d.nombres, monto: d.monto, servicio: d.servicio, mascota: d.mascota, url: d.url }));

// ── «Necesito ayuda» (transaccionales; nunca lanzan: un fallo de correo no impide guardar ni responder) ──────────────────

const SQL_AYUDA = `
  SELECT s.id_solicitud, s.asunto, s.categoria, s.tipo_datos, s.rol_origen, to_char(s.fecha_limite,'YYYY-MM-DD') AS fecha_limite,
         s.primera_respuesta_en IS NOT NULL AS respondida, u.id_usuario, u.nombres, u.apellidos, u.correo
    FROM soporte_solicitud s JOIN usuario u ON u.id_usuario = s.id_usuario
   WHERE s.id_solicitud = $1`;

const plazoAyuda = (s) => (s.categoria === 'datos'
  ? { tipo: s.tipo_datos, dias: TIPOS_DATOS[s.tipo_datos], fecha: s.fecha_limite, respondida: s.respondida } : null);
const enlacePersona = (s) => enlace(`/${s.rol_origen === 'Personal' ? 'personal' : 'cliente'}/ayuda/${s.id_solicitud}`);

async function avisarAyuda(idSolicitud, tipo, hacer) {
  try {
    const s = (await query(SQL_AYUDA, [idSolicitud])).rows[0];
    if (!s) return 'sin_solicitud';
    return await hacer(s);
  } catch (err) {
    logSecurityEvent('notificacion_fallida', { tipo, idEntidad: idSolicitud, error: err.code ?? err.message });
    return 'fallido';
  }
}

/** A la persona: «Recibimos tu solicitud #N». Una vez por solicitud. */
export const ayudaRecibida = (idSolicitud) => avisarAyuda(idSolicitud, 'ayuda_recibida', (s) => enviarUnaVez({
  idUsuario: s.id_usuario, correo: s.correo, tipo: 'ayuda_recibida', idEntidad: s.id_solicitud,
  compone: () => plantillas.ayudaRecibida({
    nombres: s.nombres, id: s.id_solicitud, asunto: s.asunto, categoria: CATEGORIAS[s.categoria], plazo: plazoAyuda(s), url: enlacePersona(s),
  }),
}));

/**
 * Al buzón de soporte (SOPORTE_CORREO): llegó una solicitud, o la persona volvió a escribir tras una respuesta. «Responder a»
 * es la persona. «Datos personales» no lleva el texto. Tope por hora (AYUDA_AVISOS_MAX_HORA): lo que sobra queda en la
 * bandeja sin correo, para no gastar el cupo diario del proveedor. Un correo por mensaje (idMensaje es la «ocurrencia»).
 */
export const ayudaAvisoSoporte = (idSolicitud, idMensaje, { nueva }) => avisarAyuda(idSolicitud, 'ayuda_aviso_soporte', async (s) => {
  if (!env.soporte.correo) return 'sin_buzon';
  const { n } = (await query(
    `SELECT count(*)::int AS n FROM notificacion_enviada WHERE tipo = 'ayuda_aviso_soporte' AND enviada_en > now() - interval '1 hour'`,
  )).rows[0];
  if (n >= env.ayuda.avisosMaxHora) {
    logSecurityEvent('ayuda_aviso_omitido', { motivo: 'tope_por_hora', idEntidad: idSolicitud });
    return 'omitido';
  }
  const m = (await query('SELECT texto FROM soporte_mensaje WHERE id_mensaje = $1 AND id_solicitud = $2', [idMensaje, idSolicitud])).rows[0];
  const extracto = s.categoria === 'datos' || !m ? null : (m.texto.length > 300 ? `${m.texto.slice(0, 300).trim()}…` : m.texto).replace(/\s+/g, ' ');
  return enviarUnaVez({
    idUsuario: s.id_usuario, correo: env.soporte.correo, tipo: 'ayuda_aviso_soporte', idEntidad: s.id_solicitud, ocurrencia: String(idMensaje),
    compone: () => ({
      ...plantillas.ayudaNueva({
        id: s.id_solicitud, persona: `${s.nombres} ${s.apellidos}`.trim(), rol: s.rol_origen === 'Personal' ? 'profesional' : 'cliente',
        categoria: CATEGORIAS[s.categoria], asunto: s.asunto, extracto, plazo: plazoAyuda(s), nueva, url: enlace(`/admin/ayuda/${s.id_solicitud}`),
      }),
      replyTo: direccionCliente(s.correo, `${s.nombres} ${s.apellidos}`),
    }),
  });
});

/** A la persona: el equipo respondió. Con el texto de la respuesta, salvo en «datos personales» (solo aviso y enlace). */
export const ayudaRespuesta = (idSolicitud, idMensaje) => avisarAyuda(idSolicitud, 'ayuda_respuesta', async (s) => {
  const m = (await query('SELECT texto FROM soporte_mensaje WHERE id_mensaje = $1 AND id_solicitud = $2', [idMensaje, idSolicitud])).rows[0];
  if (!m) return 'sin_mensaje';
  return enviarUnaVez({
    idUsuario: s.id_usuario, correo: s.correo, tipo: 'ayuda_respuesta', idEntidad: s.id_solicitud, ocurrencia: String(idMensaje),
    compone: () => plantillas.ayudaRespuesta({
      nombres: s.nombres, id: s.id_solicitud, asunto: s.asunto, texto: s.categoria === 'datos' ? null : m.texto, plazo: plazoAyuda(s), url: enlacePersona(s),
    }),
  });
});
