// «Clientes» del administrador (spec features/13-clientes-admin.md): encontrar a una persona y ver, en un solo lugar, lo que hace
// falta para atender un reclamo. Solo lectura. Las reglas de planes, usos y plazos NO se repiten aquí: salen de sus módulos.
//  · Nada clínico: de cada mascota, solo nombre, especie, raza, edad y estado.
//  · Dinero y planes: solo los del modo de pago activo (de prueba o real), como en Finanzas.
//  · Cada columna se nombra a mano (nunca `u.*`): lo que no está aquí no sale (contraseña, Google, sesión, pasarela…).
import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { logSecurityEvent } from '../../utils/logger.js';
import { listarDeUsuario } from '../suscripciones/suscripciones.service.js';
import { SQL_TIENE_USOS, sqlPagadoEnModo } from '../suscripciones/uso.js';
import { ESTADOS_PENDIENTES } from '../devoluciones/devoluciones.service.js';
import * as ayuda from '../ayuda/ayuda.service.js';

/** Cuántas filas trae cada bloque de la ficha; el total va aparte. */
const POR_BLOQUE = 10;
const PAGOS_FICHA = 20;

const SQL_CUENTA = `CASE WHEN u.estado <> 'Activo' THEN 'inactiva' WHEN NOT u.correo_verificado THEN 'por_activar' ELSE 'activa' END`;
const CITA_ABIERTA = `c.estado IN ('Programada','Confirmada')`;

/** «Tiene un plan que hoy sirve»: lo mismo que estadoEfectivo() === 'Vigente' en el modo de pago activo. */
const sqlPlanVigente = (modo, hoy) => `EXISTS (
  SELECT 1 FROM suscripcion s JOIN mascota mp ON mp.id_mascota = s.id_mascota
   WHERE mp.id_usuario = u.id_usuario AND s.estado = 'Activa' AND s.fecha_fin >= ${hoy}
     AND ${sqlPagadoEnModo(modo)}
     AND (NOT EXISTS (SELECT 1 FROM plan_servicio x WHERE x.id_plan = s.id_plan) OR ${SQL_TIENE_USOS}))`;

// «gomez» encuentra a «Gómez»: la base no tiene la extensión unaccent, así que se quitan las tildes de los dos lados.
const CON_TILDE = 'ÁÉÍÓÚÜÑáéíóúüñ';
const SIN_TILDE = 'AEIOUUNaeiouun';
const sinTildes = (expr) => `translate(${expr}, '${CON_TILDE}', '${SIN_TILDE}')`;
const quitarTildes = (t) => [...t].map((c) => SIN_TILDE[CON_TILDE.indexOf(c)] ?? c).join('');

/** Deja ver el final: 4 caracteres, o menos si el documento es corto (nunca más de la mitad). */
function enmascarar(documento) {
  const d = String(documento);
  return `••••${d.slice(-Math.min(4, Math.floor(d.length / 2)))}`;
}

/** Condición de búsqueda. El texto siempre va como parámetro y con sus comodines escapados. */
function condicionBusqueda(q, nuevo) {
  const p = nuevo(`%${ayuda.escaparLike(quitarTildes(q))}%`);
  const partes = [
    `${sinTildes("u.nombres || ' ' || u.apellidos")} ILIKE ${p}`,
    `u.correo ILIKE ${p}`,
    `u.numero_documento ILIKE ${p}`,
    `EXISTS (SELECT 1 FROM mascota mb WHERE mb.id_usuario = u.id_usuario AND ${sinTildes('mb.nombre')} ILIKE ${p})`,
  ];
  // Documento o celular escritos con puntos, espacios, guiones o +57: se comparan solo los dígitos.
  const digitos = q.replace(/[\s().+-]/g, '');
  if (/^\d{3,}$/.test(digitos)) {
    partes.push(`u.numero_documento LIKE ${nuevo(`%${digitos}%`)}`);
    partes.push(`u.telefono LIKE ${nuevo(`%${digitos.length > 10 ? digitos.replace(/^57/, '') : digitos}%`)}`);
  }
  return `(${partes.join(' OR ')})`;
}

/** Lista paginada: lo justo para reconocer a la persona. El documento sale enmascarado (completo, solo en la ficha). */
export async function listar({ q, cuenta, plan, page, limit }) {
  const modo = env.pagos.modoPrueba;
  const hoy = ahoraNegocio().fecha;
  const params = [];
  const nuevo = (valor) => { params.push(valor); return `$${params.length}`; };
  const donde = [`u.rol = 'Cliente'`];
  if (q) donde.push(condicionBusqueda(q, nuevo));
  if (cuenta) donde.push(`(${SQL_CUENTA}) = ${nuevo(cuenta)}`);
  if (plan) donde.push(sqlPlanVigente(nuevo(modo), `${nuevo(hoy)}::date`));
  const desde = `FROM usuario u WHERE ${donde.join(' AND ')}`;
  const paramsFiltro = [...params]; // el conteo no lleva las columnas ni la página

  const pagina = `SELECT u.id_usuario, u.nombres, u.apellidos, u.correo, u.telefono, u.tipo_documento, u.numero_documento, u.ciudad,
      ${SQL_CUENTA} AS cuenta, ${sqlPlanVigente(nuevo(modo), `${nuevo(hoy)}::date`)} AS plan_vigente,
      ARRAY(SELECT m.nombre FROM mascota m WHERE m.id_usuario = u.id_usuario AND m.estado = 'Activa' ORDER BY m.id_mascota) AS mascotas,
      (SELECT json_build_object('id_cita', c.id_cita, 'fecha', c.fecha, 'hora_inicio', to_char(c.hora_inicio, 'HH24:MI'), 'estado', c.estado)
         FROM cita c JOIN mascota m ON m.id_mascota = c.id_mascota
        WHERE m.id_usuario = u.id_usuario AND ${CITA_ABIERTA} AND c.fecha >= ${nuevo(hoy)}::date
        ORDER BY c.fecha, c.hora_inicio LIMIT 1) AS proxima_cita
    ${desde}
    ORDER BY ${sinTildes("lower(u.nombres || ' ' || u.apellidos)")}, u.id_usuario
    LIMIT ${nuevo(limit)} OFFSET ${nuevo((page - 1) * limit)}`;
  const [total, filas] = await Promise.all([query(`SELECT count(*)::int AS n ${desde}`, paramsFiltro), query(pagina, params)]);

  return {
    data: filas.rows.map((u) => ({
      id_cliente: u.id_usuario, nombre: `${u.nombres} ${u.apellidos}`, correo: u.correo, telefono: u.telefono,
      tipo_documento: u.tipo_documento, documento: enmascarar(u.numero_documento), ciudad: u.ciudad, cuenta: u.cuenta,
      mascotas: u.mascotas, plan_vigente: u.plan_vigente, proxima_cita: u.proxima_cita,
    })),
    meta: { page, limit, total: total.rows[0].n },
  };
}

// ── Ficha ────────────────────────────────────────────────────────────────────────────────

/** `count(*) OVER ()` viaja en cada fila: se separa en { total, items }. */
const bloque = ({ rows }) => ({ total: rows[0]?.total ?? 0, items: rows.map(({ total: _total, ...fila }) => fila) });

const citas = (idCliente, donde, orden, hoy) => query(
  `SELECT c.id_cita, c.fecha, to_char(c.hora_inicio, 'HH24:MI') AS hora_inicio, c.estado, sv.nombre AS servicio, m.nombre AS mascota,
          p.nombres || ' ' || p.apellidos AS profesional, count(*) OVER ()::int AS total
     FROM cita c
     JOIN mascota m ON m.id_mascota = c.id_mascota
     JOIN servicio sv ON sv.id_servicio = c.id_servicio
     JOIN personal p ON p.id_personal = c.id_personal
    WHERE m.id_usuario = $1 AND ${donde}
    ORDER BY ${orden} LIMIT ${POR_BLOQUE}`, [idCliente, hoy]);
// Por venir: de hoy en adelante y sin cerrar (con las reservas que esperan el pago). Todo lo demás es «últimas».
const POR_VENIR = `(c.fecha >= $2::date AND c.estado IN ('Pendiente de pago','Programada','Confirmada'))`;

// Un pago es de una suscripción o de una cita: por cualquiera de los dos se llega a la mascota y a su dueño.
const DESDE_PAGO = `
  FROM pago p
  LEFT JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
  LEFT JOIN plan pl ON pl.id_plan = s.id_plan
  LEFT JOIN cita c ON c.id_cita = p.id_cita
  LEFT JOIN servicio sv ON sv.id_servicio = c.id_servicio
  JOIN mascota m ON m.id_mascota = COALESCE(s.id_mascota, c.id_mascota)`;
const CONCEPTO = `COALESCE(pl.nombre, sv.nombre) AS concepto, m.nombre AS mascota`;

/**
 * Ficha de un cliente. 404 si no existe o si la cuenta no es de un cliente (administración, profesionales). Abrirla deja un evento
 * de seguridad con los dos identificadores, sin datos personales.
 */
export async function ficha(admin, idCliente) {
  const modo = env.pagos.modoPrueba;
  const hoy = ahoraNegocio().fecha;
  const u = (await query(
    `SELECT u.id_usuario AS id_cliente, u.nombres, u.apellidos, u.tipo_documento, u.numero_documento, u.correo, u.telefono,
            u.direccion, u.ciudad, u.fecha_registro, ${SQL_CUENTA} AS cuenta, u.correo_verificado
       FROM usuario u WHERE u.id_usuario = $1 AND u.rol = 'Cliente'`, [idCliente])).rows[0];
  if (!u) throw AppError.noEncontrado('Cliente no encontrado');
  logSecurityEvent('ficha_cliente_abierta', { id_admin: admin.id, id_cliente: u.id_cliente });

  const [mascotas, planes, proximas, ultimas, pagos, devoluciones, solicitudes] = await Promise.all([
    query(
      `SELECT id_mascota, nombre, especie, raza, estado,
              CASE WHEN fecha_nacimiento <= $2::date
                THEN (extract(year FROM age($2::date, fecha_nacimiento)) * 12 + extract(month FROM age($2::date, fecha_nacimiento)))::int END AS edad_meses
         FROM mascota WHERE id_usuario = $1 ORDER BY (estado <> 'Activa'), id_mascota`, [idCliente, hoy]),
    listarDeUsuario(idCliente),
    citas(idCliente, POR_VENIR, 'c.fecha, c.hora_inicio, c.id_cita', hoy),
    citas(idCliente, `NOT ${POR_VENIR}`, 'c.fecha DESC, c.hora_inicio DESC, c.id_cita DESC', hoy),
    query(
      `SELECT p.id_pago, p.fecha_pago AS fecha, CASE WHEN p.id_cita IS NULL THEN 'plan' ELSE 'cita' END AS origen, ${CONCEPTO}, p.id_cita,
              p.valor::float8 AS valor, p.medio_pago, p.referencia, p.estado,
              (p.estado = 'Pendiente' AND p.id_transaccion IS NULL AND COALESCE(p.expira_en < now(), FALSE)) AS vencido, count(*) OVER ()::int AS total
         ${DESDE_PAGO} WHERE m.id_usuario = $1 AND p.es_prueba = $2
        ORDER BY p.fecha_pago DESC, p.id_pago DESC LIMIT ${PAGOS_FICHA}`, [idCliente, modo]),
    query(
      `SELECT d.id_devolucion, d.id_pago, d.id_cita, ${CONCEPTO}, d.monto::float8 AS monto, d.estado, d.fecha_solicitud, d.fecha_proceso,
              count(*) OVER ()::int AS total, count(*) FILTER (WHERE d.estado = ANY($3)) OVER ()::int AS pendientes
         ${DESDE_PAGO} JOIN devolucion d ON d.id_pago = p.id_pago WHERE m.id_usuario = $1 AND p.es_prueba = $2
        ORDER BY (d.estado = ANY($3)) DESC, d.fecha_solicitud DESC, d.id_devolucion DESC LIMIT ${PAGOS_FICHA}`, [idCliente, modo, ESTADOS_PENDIENTES]),
    // El mismo listado que ve la persona en «Mis solicitudes» (con sus plazos), sin el texto de la conversación.
    ayuda.listar({ id: idCliente, rol: 'Cliente' }, { vista: 'todas', limite: POR_BLOQUE, pagina: 1 }),
  ]);

  return {
    modo_prueba: modo,
    cliente: u,
    mascotas: mascotas.rows,
    planes,
    citas: { proximas: bloque(proximas), ultimas: bloque(ultimas) },
    pagos: bloque(pagos),
    devoluciones: {
      total: devoluciones.rows[0]?.total ?? 0,
      pendientes: devoluciones.rows[0]?.pendientes ?? 0,
      items: devoluciones.rows.map(({ total: _total, pendientes: _pendientes, ...d }) => d),
    },
    ayuda: { total: solicitudes.total, items: solicitudes.items.map(({ extracto: _extracto, respuesta_nueva: _nueva, ...s }) => s) },
  };
}
