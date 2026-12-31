// «Necesito ayuda»: solicitudes de clientes y profesionales y su bandeja para la administración
// (spec: features/11-ayuda.md). Quién ve qué se decide AQUÍ, no en la base (la API entra con petcare_app, que salta RLS):
//  · Cliente y Personal solo ven, responden y cierran LO SUYO; una solicitud ajena responde 404 (no revela que existe).
//  · El administrador ve y responde todas, y es el único que reabre. No crea solicitudes (lo impide la ruta).
// Estados: Abierta (espera al equipo) → Respondida (espera a la persona) → Cerrada. Responder, cerrar y reabrir bloquean la fila
// (SELECT … FOR UPDATE): dos acciones a la vez se ordenan y nunca dejan un estado a medias.
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { sumarDiasHabiles, estadoDelPlazo } from '../../utils/diasHabiles.js';
import { logSistema } from '../../utils/logger.js';
import * as avisos from '../notificaciones/notificaciones.service.js';
import { CATEGORIAS, TIPOS_DATOS } from './ayuda.schema.js';

// Clave del bloqueo por persona: serializa lo que ESA persona escribe, para que los topes se cuenten exactos aun con dos
// peticiones a la vez (siempre se toma ANTES del bloqueo de la fila; el administrador no lo toma, así no hay interbloqueo).
const BLOQUEO_PERSONA = 7021;
const esAdmin = (user) => user.rol === 'Administrador';

const alternativa = () => (env.soporte.correo ? ` Si es urgente, escríbenos a ${env.soporte.correo}.` : '');
const limite = (mensaje, tipo) => new AppError('LIMITE_SOLICITUDES', 429, mensaje, { tipo, correo_soporte: env.soporte.correo || null });
const cerrada = () => new AppError('SOLICITUD_CERRADA', 409, 'Esta solicitud ya está cerrada. Si necesitas algo más, abre una nueva solicitud.');
const noExiste = () => AppError.noEncontrado('No encontramos esa solicitud');
const sinRespuesta = () => new AppError('DATOS_SIN_RESPUESTA', 409,
  'Es una solicitud de datos personales y el equipo aún no la ha respondido. Respóndela antes de cerrarla.');

// Vistas de la bandeja (partición: cada solicitud cae en UNA). «Mis datos personales» sigue en «por atender» hasta que
// alguien la cierre: su plazo es legal y no se puede perder de vista por haber contestado una vez.
const SQL_VISTAS = {
  por_atender: `(s.estado = 'Abierta' OR (s.categoria = 'datos' AND s.estado = 'Respondida'))`,
  respondidas: `(s.estado = 'Respondida' AND s.categoria <> 'datos')`,
  cerradas: `s.estado = 'Cerrada'`,
};

// ── Lectura ──────────────────────────────────────────────────────────────────────────────

const COLS = `
  s.id_solicitud, s.categoria, s.tipo_datos, s.asunto, s.estado, s.rol_origen, s.id_cita, s.creada_en, s.actualizada_en,
  s.sin_responder_desde, s.primera_respuesta_en, s.cerrada_en, s.cerrada_por, to_char(s.fecha_limite,'YYYY-MM-DD') AS fecha_limite,
  (s.ultima_respuesta_en IS NOT NULL AND (s.usuario_visto_en IS NULL OR s.usuario_visto_en < s.ultima_respuesta_en)) AS respuesta_nueva,
  u.id_usuario, u.nombres, u.apellidos, u.correo, u.telefono`;

/**
 * Plazo legal de una solicitud de datos personales (null en las demás). Corre hasta la PRIMERA respuesta del equipo: desde
 * entonces el nivel es «respondida» (ya no es «por vencer» ni «vencida», aunque siga abierta por cerrar). Cerrada = ya no corre.
 */
function plazoDe(fila, hoy) {
  if (fila.categoria !== 'datos') return null;
  const base = { tipo: fila.tipo_datos, dias_plazo: TIPOS_DATOS[fila.tipo_datos], fecha_limite: fila.fecha_limite };
  if (fila.estado === 'Cerrada') return { ...base, dias_habiles: null, nivel: 'cerrada' };
  if (fila.primera_respuesta_en) return { ...base, dias_habiles: null, nivel: 'respondida', respondida_en: fila.primera_respuesta_en };
  return { ...base, ...estadoDelPlazo(fila.fecha_limite, hoy) };
}

function darForma(fila, user, hoy) {
  const admin = esAdmin(user);
  return {
    id_solicitud: fila.id_solicitud,
    categoria: fila.categoria,
    categoria_nombre: CATEGORIAS[fila.categoria],
    tipo_datos: fila.tipo_datos,
    asunto: fila.asunto,
    estado: fila.estado,
    id_cita: fila.id_cita,
    creada_en: fila.creada_en,
    actualizada_en: fila.actualizada_en,
    sin_responder_desde: fila.sin_responder_desde,
    primera_respuesta_en: fila.primera_respuesta_en,
    cerrada_en: fila.cerrada_en,
    cerrada_por: fila.cerrada_por,
    plazo: plazoDe(fila, hoy),
    ...(admin
      ? { persona: { nombre: `${fila.nombres} ${fila.apellidos}`.trim(), rol: fila.rol_origen, correo: fila.correo, id_cliente: fila.rol_origen === 'Cliente' ? fila.id_usuario : null } }
      : { respuesta_nueva: fila.respuesta_nueva }),
    ...(fila.extracto !== undefined ? { extracto: fila.extracto } : {}),
  };
}

export const escaparLike = (t) => t.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Lista paginada. Una persona solo recibe lo suyo (el filtro sale de la sesión, nunca de un parámetro); el administrador, todo. */
export async function listar(user, q) {
  const admin = esAdmin(user);
  const hoy = ahoraNegocio().fecha;
  const params = [];
  const donde = [];
  const nuevo = (valor) => { params.push(valor); return `$${params.length}`; };

  if (!admin) donde.push(`s.id_usuario = ${nuevo(user.id)}`);
  if (q.categoria) donde.push(`s.categoria = ${nuevo(q.categoria)}`);
  if (SQL_VISTAS[q.vista]) donde.push(SQL_VISTAS[q.vista]);
  if (q.q) {
    const p = nuevo(`%${escaparLike(q.q)}%`);
    donde.push(admin
      ? `(s.asunto ILIKE ${p} OR (u.nombres || ' ' || u.apellidos) ILIKE ${p} OR u.correo ILIKE ${p})`
      : `s.asunto ILIKE ${p}`);
  }
  const filtro = donde.length ? `WHERE ${donde.join(' AND ')}` : '';

  // Bandeja del administrador: primero lo de datos personales que el equipo AÚN NO HA RESPONDIDO (su plazo legal corre; por fecha
  // límite), luego lo que espera al equipo (lo más antiguo arriba) y al final lo demás (incluidas las de datos ya respondidas). Una persona: primero lo que tiene respuesta nueva, luego lo abierto.
  const orden = admin
    ? `(s.categoria = 'datos' AND s.estado <> 'Cerrada' AND s.primera_respuesta_en IS NULL) DESC,
       CASE WHEN s.categoria = 'datos' AND s.estado <> 'Cerrada' AND s.primera_respuesta_en IS NULL THEN s.fecha_limite END ASC,
       (s.estado = 'Abierta') DESC,
       CASE WHEN s.estado = 'Abierta' THEN s.sin_responder_desde END ASC,
       s.actualizada_en DESC, s.id_solicitud DESC`
    : `(s.ultima_respuesta_en IS NOT NULL AND (s.usuario_visto_en IS NULL OR s.usuario_visto_en < s.ultima_respuesta_en)) DESC,
       (s.estado <> 'Cerrada') DESC, s.actualizada_en DESC, s.id_solicitud DESC`;

  const desde = `FROM soporte_solicitud s JOIN usuario u ON u.id_usuario = s.id_usuario ${filtro}`;
  const paramsFiltro = [...params]; // el conteo no lleva LIMIT ni OFFSET
  const [{ rows: [{ total }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS total ${desde}`, paramsFiltro),
    query(
      `SELECT ${COLS},
              (SELECT left(m.texto, 160) FROM soporte_mensaje m WHERE m.id_solicitud = s.id_solicitud
                ORDER BY m.creado_en DESC, m.id_mensaje DESC LIMIT 1) AS extracto
         ${desde} ORDER BY ${orden} LIMIT ${nuevo(q.limite)} OFFSET ${nuevo((q.pagina - 1) * q.limite)}`,
      params,
    ),
  ]);
  return { total, pagina: q.pagina, limite: q.limite, items: rows.map((f) => darForma(f, user, hoy)) };
}

/** Una solicitud con su conversación. 404 si no existe o no es de quien la pide (el administrador ve todas). */
export async function detalle(user, id) {
  const admin = esAdmin(user);
  const fila = (await query(
    `SELECT ${COLS} FROM soporte_solicitud s JOIN usuario u ON u.id_usuario = s.id_usuario
      WHERE s.id_solicitud = $1 AND ($2 OR s.id_usuario = $3)`,
    [id, admin, user.id],
  )).rows[0];
  if (!fila) throw noExiste();
  const [mensajes, cita] = await Promise.all([
    query(`SELECT id_mensaje, autor, texto, creado_en FROM soporte_mensaje WHERE id_solicitud = $1 ORDER BY creado_en, id_mensaje`, [id]),
    fila.id_cita
      ? query(
        `SELECT c.id_cita, to_char(c.fecha,'YYYY-MM-DD') AS fecha, to_char(c.hora_inicio,'HH24:MI') AS hora, c.estado,
                sv.nombre AS servicio, m.nombre AS mascota
           FROM cita c JOIN servicio sv ON sv.id_servicio = c.id_servicio JOIN mascota m ON m.id_mascota = c.id_mascota
          WHERE c.id_cita = $1`, [fila.id_cita])
      : null,
  ]);
  const base = darForma(fila, user, ahoraNegocio().fecha);
  return {
    ...base,
    ...(admin ? { persona: { ...base.persona, telefono: fila.telefono } } : {}),
    cita: cita?.rows[0] ?? null,
    // La persona nunca ve QUÉ administrador respondió: solo «el equipo».
    mensajes: mensajes.rows,
  };
}

/** Cifras para el punto del menú (persona) y la tarjeta del Panel (administrador). */
export async function resumen(user) {
  if (!esAdmin(user)) {
    const r = (await query(
      `SELECT count(*) FILTER (WHERE ultima_respuesta_en IS NOT NULL AND (usuario_visto_en IS NULL OR usuario_visto_en < ultima_respuesta_en))::int AS respuestas_nuevas,
              count(*) FILTER (WHERE estado <> 'Cerrada')::int AS abiertas
         FROM soporte_solicitud WHERE id_usuario = $1`, [user.id])).rows[0];
    return r;
  }
  const hoy = ahoraNegocio().fecha;
  const [conteo, datos] = await Promise.all([
    query(`SELECT count(*) FILTER (WHERE ${SQL_VISTAS.por_atender})::int AS por_atender,
                  count(*) FILTER (WHERE ${SQL_VISTAS.respondidas})::int AS respondidas
             FROM soporte_solicitud s`),
    query(`SELECT to_char(fecha_limite,'YYYY-MM-DD') AS fecha_limite, primera_respuesta_en IS NOT NULL AS respondida
             FROM soporte_solicitud WHERE categoria = 'datos' AND estado <> 'Cerrada'`),
  ]);
  // Sin responder: el plazo corre (en plazo / por vencer / vencida). Respondidas: ya las atendió el equipo y solo falta cerrarlas.
  const sinResponder = datos.rows.filter((f) => !f.respondida).map((f) => estadoDelPlazo(f.fecha_limite, hoy).nivel);
  return {
    ...conteo.rows[0],
    datos_abiertas: datos.rows.length,
    datos_sin_responder: sinResponder.length,
    datos_por_vencer: sinResponder.filter((n) => n === 'por_vencer').length,
    datos_vencidas: sinResponder.filter((n) => n === 'vencida').length,
    datos_respondidas: datos.rows.length - sinResponder.length,
  };
}

// ── Escritura ────────────────────────────────────────────────────────────────────────────

/** La cita debe ser de quien escribe: del cliente (su mascota) o del profesional (su agenda). 404 si no lo es. */
async function validarCita(c, user, idCita) {
  const sql = user.rol === 'Personal'
    ? `SELECT 1 FROM cita c JOIN personal p ON p.id_personal = c.id_personal WHERE c.id_cita = $1 AND p.id_usuario = $2`
    : `SELECT 1 FROM cita c JOIN mascota m ON m.id_mascota = c.id_mascota WHERE c.id_cita = $1 AND m.id_usuario = $2`;
  if (!(await c.query(sql, [idCita, user.id])).rowCount) throw AppError.noEncontrado('No encontramos esa cita en tu cuenta');
}

/** Topes de solicitudes nuevas. «Datos personales» tiene los suyos, más altos, y no gasta los de las demás. */
async function topeSolicitudes(c, idUsuario, esDatos) {
  const { abiertas, hoy } = (await c.query(
    `SELECT count(*) FILTER (WHERE estado <> 'Cerrada')::int AS abiertas,
            count(*) FILTER (WHERE creada_en > now() - interval '24 hours')::int AS hoy
       FROM soporte_solicitud WHERE id_usuario = $1 AND (categoria = 'datos') = $2`, [idUsuario, esDatos])).rows[0];
  const L = env.ayuda;
  const tema = esDatos ? ' de datos personales' : '';
  if (abiertas >= (esDatos ? L.datosMaxAbiertas : L.maxAbiertas)) {
    throw limite(`Ya tienes ${abiertas} solicitudes${tema} sin cerrar. Cierra las que ya se resolvieron o espera la respuesta del equipo.${alternativa()}`, 'abiertas');
  }
  if (hoy >= (esDatos ? L.datosMaxNuevasDia : L.maxNuevasDia)) {
    throw limite(`Enviaste muchas solicitudes${tema} hoy. Inténtalo de nuevo mañana.${alternativa()}`, 'diario');
  }
}

/** Topes de mensajes de la persona (los suyos, en la solicitud y en 24 horas). Mismo cubo que la solicitud: datos aparte. */
async function topeMensajes(c, idUsuario, esDatos, idSolicitud = 0) {
  const { dia, en_solicitud: enSolicitud } = (await c.query(
    `SELECT count(*) FILTER (WHERE m.creado_en > now() - interval '24 hours')::int AS dia,
            count(*) FILTER (WHERE m.id_solicitud = $3)::int AS en_solicitud
       FROM soporte_mensaje m JOIN soporte_solicitud s ON s.id_solicitud = m.id_solicitud
      WHERE s.id_usuario = $1 AND m.autor = 'persona' AND (s.categoria = 'datos') = $2`, [idUsuario, esDatos, idSolicitud])).rows[0];
  if (idSolicitud && enSolicitud >= env.ayuda.maxMensajesSolicitud) {
    throw limite(`Esta conversación ya tiene muchos mensajes tuyos. Espera la respuesta del equipo.${alternativa()}`, 'mensajes_solicitud');
  }
  if (dia >= env.ayuda.maxMensajesDia) {
    throw limite(`Enviaste muchos mensajes hoy. Inténtalo de nuevo mañana.${alternativa()}`, 'mensajes_dia');
  }
}

/**
 * Crea la solicitud con su primer mensaje. Idempotente por `clave`: repetir el envío (doble clic, reintento de red) devuelve la
 * MISMA solicitud, sin contar de nuevo para los topes y sin enviar otro correo. Devuelve { repetida, solicitud }.
 */
export async function crear(user, b) {
  const esDatos = b.categoria === 'datos';
  const r = await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1, $2)', [BLOQUEO_PERSONA, user.id]);
    const previa = await c.query('SELECT id_solicitud FROM soporte_solicitud WHERE id_usuario = $1 AND clave_cliente = $2', [user.id, b.clave]);
    if (previa.rowCount) return { id: previa.rows[0].id_solicitud, repetida: true };

    if (b.id_cita) await validarCita(c, user, b.id_cita);
    await topeSolicitudes(c, user.id, esDatos);
    await topeMensajes(c, user.id, esDatos);

    // El plazo legal se cuenta en días HÁBILES de Colombia desde el día siguiente al de recibo.
    const fechaLimite = esDatos ? sumarDiasHabiles(ahoraNegocio().fecha, TIPOS_DATOS[b.tipo_datos]) : null;
    const s = await c.query(
      `INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, tipo_datos, asunto, id_cita, clave_cliente, fecha_limite, sin_responder_desde)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now()) RETURNING id_solicitud`,
      [user.id, user.rol, b.categoria, b.tipo_datos ?? null, b.asunto, b.id_cita ?? null, b.clave, fechaLimite]);
    const id = s.rows[0].id_solicitud;
    const m = await c.query(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES ($1,'persona',$2) RETURNING id_mensaje`, [id, b.mensaje]);
    return { id, idMensaje: m.rows[0].id_mensaje, repetida: false };
  });

  if (!r.repetida) { // nunca lanzan: un fallo de correo no deshace lo guardado
    await avisos.ayudaRecibida(r.id);
    await avisos.ayudaAvisoSoporte(r.id, r.idMensaje, { nueva: true });
  }
  return { repetida: r.repetida, solicitud: await detalle(user, r.id) };
}

/** Bloquea la fila de la solicitud (solo si es de quien actúa, o si es administrador). 404 si no. */
async function bloquear(c, user, id) {
  const s = (await c.query(
    `SELECT id_solicitud, id_usuario, estado, categoria, primera_respuesta_en FROM soporte_solicitud
      WHERE id_solicitud = $1 AND ($2 OR id_usuario = $3) FOR UPDATE`,
    [id, esAdmin(user), user.id])).rows[0];
  if (!s) throw noExiste();
  return s;
}

/**
 * Agrega un mensaje. La persona deja la solicitud «Abierta» (espera al equipo); el equipo la deja «Respondida». Una cerrada no
 * admite mensajes. `clave` (opcional) hace idempotente el reintento del mismo envío. Devuelve { repetido, solicitud }.
 */
export async function responder(user, id, { texto, clave }) {
  const admin = esAdmin(user);
  const r = await withTransaction(async (c) => {
    if (!admin) await c.query('SELECT pg_advisory_xact_lock($1, $2)', [BLOQUEO_PERSONA, user.id]);
    const s = await bloquear(c, user, id);
    if (clave && (await c.query('SELECT 1 FROM soporte_mensaje WHERE id_solicitud = $1 AND clave_cliente = $2', [id, clave])).rowCount) {
      return { repetido: true };
    }
    if (s.estado === 'Cerrada') throw cerrada();
    if (!admin) await topeMensajes(c, user.id, s.categoria === 'datos', id);

    const m = await c.query(
      `INSERT INTO soporte_mensaje (id_solicitud, autor, id_admin, texto, clave_cliente) VALUES ($1,$2,$3,$4,$5) RETURNING id_mensaje`,
      [id, admin ? 'equipo' : 'persona', admin ? user.id : null, texto, clave ?? null]);
    await c.query(
      admin
        ? `UPDATE soporte_solicitud SET estado = 'Respondida', sin_responder_desde = NULL,
                  primera_respuesta_en = COALESCE(primera_respuesta_en, now()), ultima_respuesta_en = now(), actualizada_en = now()
            WHERE id_solicitud = $1`
        : `UPDATE soporte_solicitud SET estado = 'Abierta', actualizada_en = now(),
                  sin_responder_desde = CASE WHEN estado = 'Respondida' THEN now() ELSE COALESCE(sin_responder_desde, now()) END
            WHERE id_solicitud = $1`,
      [id]);
    return { repetido: false, idMensaje: m.rows[0].id_mensaje, volvio: !admin && s.estado === 'Respondida' };
  });

  if (!r.repetido) {
    if (admin) await avisos.ayudaRespuesta(id, r.idMensaje);
    else if (r.volvio) await avisos.ayudaAvisoSoporte(id, r.idMensaje, { nueva: false }); // solo si estaba esperando a la persona
  }
  return { repetido: r.repetido, solicitud: await detalle(user, id) };
}

/**
 * Cierra (la persona, o el administrador). Cerrar una ya cerrada no es un error: devuelve lo que hay. El administrador NO puede
 * cerrar una de «Mis datos personales» que el equipo aún no ha respondido (409 DATOS_SIN_RESPUESTA): cerrarla sería dejar sin
 * respuesta un derecho con plazo legal. La persona sí puede cerrar la suya. La comprobación se hace con la fila bloqueada, así que
 * una respuesta y un cierre simultáneos se ordenan: o responde y luego cierra, o el cierre se rechaza.
 */
export async function cerrar(user, id) {
  await withTransaction(async (c) => {
    if (!esAdmin(user)) await c.query('SELECT pg_advisory_xact_lock($1, $2)', [BLOQUEO_PERSONA, user.id]);
    const s = await bloquear(c, user, id);
    if (s.estado === 'Cerrada') return;
    if (esAdmin(user) && s.categoria === 'datos' && !s.primera_respuesta_en) throw sinRespuesta();
    await c.query(
      `UPDATE soporte_solicitud SET estado = 'Cerrada', cerrada_en = now(), cerrada_por = $2, sin_responder_desde = NULL, actualizada_en = now()
        WHERE id_solicitud = $1`,
      [id, esAdmin(user) ? 'equipo' : 'persona']);
  });
  return detalle(user, id);
}

/** Reabre una cerrada (solo el administrador): vuelve a «Abierta», es decir, a la lista de lo que hay que atender. */
export async function reabrir(user, id) {
  await withTransaction(async (c) => {
    const s = await bloquear(c, user, id);
    if (s.estado !== 'Cerrada') return;
    await c.query(
      `UPDATE soporte_solicitud SET estado = 'Abierta', cerrada_en = NULL, cerrada_por = NULL, sin_responder_desde = now(), actualizada_en = now()
        WHERE id_solicitud = $1`, [id]);
  });
  return detalle(user, id);
}

/** La persona vio la conversación: quita el «Respuesta nueva». No cambia nada más (ni la fecha de actividad). */
export async function marcarVista(user, id) {
  if (esAdmin(user)) { await detalle(user, id); return { ok: true }; }
  const r = await query('UPDATE soporte_solicitud SET usuario_visto_en = now() WHERE id_solicitud = $1 AND id_usuario = $2', [id, user.id]);
  if (!r.rowCount) throw noExiste();
  return { ok: true };
}

// ── Mantenimiento (lo llama el planificador; ver notificaciones.routes.js y scripts/ayuda-mantenimiento.js) ────────────

/**
 * Cierra las solicitudes RESPONDIDAS que la persona no contestó en AYUDA_AUTOCIERRE_DIAS días. «Mis datos personales» nunca
 * se cierra sola. Es una sola sentencia: si la persona contesta a la vez, una de las dos gana entera (la fila se bloquea).
 */
export async function autocerrar({ simulacro = false } = {}) {
  const dias = env.ayuda.autocierreDias;
  if (!dias) return 0;
  const donde = `estado = 'Respondida' AND categoria <> 'datos' AND ultima_respuesta_en < now() - make_interval(days => $1::int)`;
  // Simulacro: solo CUENTA las que cerraría; no modifica nada.
  if (simulacro) return (await query(`SELECT count(*)::int AS n FROM soporte_solicitud WHERE ${donde}`, [dias])).rows[0].n;
  const r = await query(
    `UPDATE soporte_solicitud SET estado = 'Cerrada', cerrada_en = now(), cerrada_por = 'sistema', sin_responder_desde = NULL, actualizada_en = now()
      WHERE ${donde} RETURNING id_solicitud`, [dias]);
  return r.rowCount;
}

// Propuesta que se usa SOLO para contar en el simulacro cuando la variable aún no está configurada (no borra nada).
const PROPUESTA_MESES = { generales: 12, datos: 24 };

/**
 * Retención: borra las solicitudes CERRADAS que superan los meses configurados (AYUDA_RETENCION_MESES para las generales,
 * AYUDA_RETENCION_DATOS_MESES para las de datos personales). APAGADA POR DEFECTO: con la variable en 0 o vacía no borra nada
 * de esa clase. `simulacro` solo CUENTA lo que borraría (con la propuesta de 12 y 24 meses si no hay variable), sin borrar.
 * Nunca toca solicitudes abiertas ni respondidas. Borra la solicitud y sus mensajes (ON DELETE CASCADE) y sus avisos enviados.
 */
export async function depurar({ simulacro = false } = {}) {
  const L = env.ayuda;
  const config = { generales: L.retencionMeses, datos: L.retencionDatosMeses };
  const resultado = { activa: config.generales > 0 || config.datos > 0, simulacro: Boolean(simulacro), generales: 0, datos: 0, borradas: 0 };
  if (!resultado.activa && !simulacro) return resultado;

  for (const [clase, esDatos] of [['generales', false], ['datos', true]]) {
    const meses = config[clase] || (simulacro ? PROPUESTA_MESES[clase] : 0);
    if (!meses) continue;
    const condicion = `estado = 'Cerrada' AND (categoria = 'datos') = $1 AND cerrada_en < now() - make_interval(months => $2::int)`;
    if (simulacro) {
      resultado[clase] = (await query(`SELECT count(*)::int AS n FROM soporte_solicitud WHERE ${condicion}`, [esDatos, meses])).rows[0].n;
    } else {
      // La condición viaja en el propio DELETE: si alguien reabre la solicitud a la vez, ya no cumple y no se borra.
      const r = await query(`DELETE FROM soporte_solicitud WHERE ${condicion} RETURNING id_solicitud`, [esDatos, meses]);
      const ids = r.rows.map((f) => f.id_solicitud);
      if (ids.length) {
        await query(
          `DELETE FROM notificacion_enviada WHERE tipo IN ('ayuda_recibida','ayuda_aviso_soporte','ayuda_respuesta') AND id_entidad = ANY($1::int[])`, [ids]);
      }
      resultado[clase] = ids.length;
      resultado.borradas += ids.length;
    }
  }
  if (resultado.borradas) logSistema('info', 'ayuda_depuracion', { borradas: resultado.borradas }); // solo cantidades
  return resultado;
}

/**
 * Lo que corre el planificador: autocierre y retención (esta última, apagada si no está configurada). Con `simulacro` NO
 * modifica nada: ambas partes solo cuentan lo que harían.
 */
export async function mantenimiento({ simulacro = false } = {}) {
  return { autocierre: await autocerrar({ simulacro }), depuracion: await depurar({ simulacro }) };
}
