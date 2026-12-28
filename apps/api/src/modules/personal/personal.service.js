import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import crypto from 'node:crypto';
import { hashPassword } from '../../utils/password.js';
import { env } from '../../config/env.js';
import { correoDisponible } from '../../mail/transporte.js';
import { enviarActivacion, exigirUnicos, solicitarReset } from '../auth/auth.service.js';
import { invalidarSesion, revocarSesiones } from '../../utils/sesiones.js';
import { exigirContacto } from '../../utils/datosContacto.js';
import { ciudadParaGuardar } from '../citas/cobertura.js';
import { completarMontos } from '../finanzas/produccion.js';

const COLS = `p.id_personal, p.id_empresa, p.numero_documento, p.nombres, p.apellidos, p.cargo,
  p.tarjeta_profesional, p.telefono, p.correo, p.zona_cobertura, p.estado, p.porcentaje_pago::float8 AS porcentaje_pago,
  (p.id_usuario IS NOT NULL) AS tiene_cuenta,
  (u.id_usuario IS NOT NULL AND NOT u.correo_verificado) AS activacion_pendiente`;
const DESDE = 'FROM personal p LEFT JOIN usuario u ON u.id_usuario = p.id_usuario';

async function obtener(idPersonal, db = { query }) {
  const r = await db.query(`SELECT ${COLS} ${DESDE} WHERE p.id_personal = $1`, [idPersonal]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Profesional no encontrado');
  return r.rows[0];
}

export async function listar() {
  const r = await query(`SELECT ${COLS} ${DESDE} ORDER BY p.estado, p.nombres, p.apellidos`);
  return r.rows;
}

const tokenDeDesarrollo = (token) => (env.isProd ? undefined : token);

/**
 * Crea la ficha y, opcionalmente, su cuenta de acceso (rol Personal) en una transacción.
 * La cuenta nace SIN contraseña elegida y sin correo verificado: se envía la invitación y el
 * profesional fija su contraseña al activarla. El administrador nunca conoce ni escribe una.
 */
export async function crear(data, admin) {
  const { cuenta, tipo_documento: tipoDocumento, ...entrada } = data;
  // Celular y documento con el formato oficial (400 con el detalle por campo si no valen); sin tipo, cédula de ciudadanía.
  const ficha = { ...entrada, ...exigirContacto({ tipo_documento: tipoDocumento, numero_documento: entrada.numero_documento, telefono: entrada.telefono }) };
  if (cuenta && cuenta.autoriza_datos !== true) {
    throw AppError.negocio('CONSENTIMIENTO_REQUERIDO',
      'El profesional debe autorizar el tratamiento de datos personales (Ley 1581 de 2012)');
  }
  if (cuenta && !correoDisponible()) {
    throw new AppError('CORREO_NO_CONFIGURADO', 503, 'No se puede crear la cuenta: el envío de correo no está disponible');
  }

  // El administrador sí recibe el motivo exacto (B13): es un actor autenticado y de confianza.
  const pers = await query('SELECT numero_documento = $1 AS por_doc, correo = $2 AS por_correo FROM personal WHERE numero_documento = $1 OR correo = $2',
    [ficha.numero_documento, ficha.correo]);
  if (pers.rows.some((f) => f.por_correo)) throw AppError.conflicto('Ya existe un profesional con ese correo');
  if (pers.rows.some((f) => f.por_doc)) throw AppError.conflicto('Ya existe un profesional con ese documento');
  if (cuenta) await exigirUnicos(ficha.correo, ficha.numero_documento);

  const hash = cuenta ? await hashPassword(crypto.randomBytes(48).toString('base64')) : null;

  const creado = await withTransaction(async (client) => {
    let idUsuario = null;
    if (cuenta) {
      const u = await client.query(
        `INSERT INTO usuario (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
                              direccion, ciudad, contrasena_hash, rol, autoriza_datos,
                              correo_verificado, contrasena_pendiente)
         VALUES ($9,$1,$2,$3,$4,$5,$6,$7,$8,'Personal',TRUE,FALSE,TRUE) RETURNING id_usuario`,
        [ficha.numero_documento, ficha.nombres, ficha.apellidos, ficha.correo, ficha.telefono,
         cuenta.direccion, ciudadParaGuardar(cuenta.ciudad), hash, tipoDocumento],
      );
      idUsuario = u.rows[0].id_usuario;
    }
    const r = await client.query(
      `INSERT INTO personal (id_empresa, numero_documento, nombres, apellidos, cargo,
                             tarjeta_profesional, telefono, correo, zona_cobertura, id_usuario)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id_personal`,
      [ficha.id_empresa ?? null, ficha.numero_documento, ficha.nombres, ficha.apellidos, ficha.cargo,
       ficha.tarjeta_profesional ?? null, ficha.telefono, ficha.correo, ficha.zona_cobertura ?? null, idUsuario],
    );
    return { personal: await obtener(r.rows[0].id_personal, client), idUsuario };
  });
  if (!cuenta) return creado.personal;
  // El correo se envía tras confirmar la transacción; si falla, el admin puede reenviarlo.
  const activacion = await invitar(creado.personal.id_personal, admin);
  return { ...creado.personal, ...activacion };
}

/** Datos de la cuenta enlazada a una ficha (404 si no tiene). */
async function cuentaDe(idPersonal) {
  const r = await query(
    `SELECT u.id_usuario, u.nombres, u.correo, u.estado, u.correo_verificado, u.contrasena_pendiente
       FROM personal p JOIN usuario u ON u.id_usuario = p.id_usuario WHERE p.id_personal = $1`, [idPersonal]);
  if (r.rowCount === 0) {
    await obtener(idPersonal); // 404 si la ficha no existe
    throw AppError.negocio('SIN_CUENTA', 'Este profesional no tiene cuenta de acceso');
  }
  return r.rows[0];
}

async function invitar(idPersonal, admin) {
  const u = await cuentaDe(idPersonal);
  const invitadoPor = admin ? `${admin.nombres} ${admin.apellidos}`.trim() : undefined;
  const { token, enviado } = await enviarActivacion(u, { invitadoPor });
  return { correo_enviado: enviado, ...(tokenDeDesarrollo(token) && { token_dev: tokenDeDesarrollo(token) }) };
}

/** Reenvía la invitación de activación (solo mientras la cuenta esté pendiente). */
export async function reenviarActivacion(idPersonal, admin) {
  const u = await cuentaDe(idPersonal);
  if (u.correo_verificado) {
    throw AppError.negocio('CUENTA_YA_ACTIVA', 'La cuenta ya está activa. Envía un enlace para restablecer la contraseña.');
  }
  if (u.estado !== 'Activo') throw AppError.negocio('CUENTA_INACTIVA', 'La cuenta está inactiva');
  return invitar(idPersonal, admin);
}

/** Envía al profesional con acceso activo el enlace para restablecer su contraseña. */
export async function enviarRestablecimiento(idPersonal) {
  const u = await cuentaDe(idPersonal);
  if (!u.correo_verificado) {
    throw AppError.negocio('CUENTA_PENDIENTE', 'La cuenta aún no está activada. Reenvía la activación.');
  }
  if (u.estado !== 'Activo') throw AppError.negocio('CUENTA_INACTIVA', 'La cuenta está inactiva');
  const { tokenDev } = await solicitarReset(u.correo);
  return { ...(tokenDev && { token_dev: tokenDev }) };
}

/** Edita la ficha; el estado se sincroniza con la cuenta enlazada (Inactivo ⇒ no inicia sesión). */
export async function actualizar(idPersonal, entrada) {
  const actual = await obtener(idPersonal);
  const data = { ...entrada };
  // El celular solo se valida si cambia: una ficha con datos anteriores se puede editar (cargo, zona, estado) sin tocarlo.
  if (data.telefono !== undefined) data.telefono = exigirContacto({ telefono: data.telefono }, actual).telefono;
  const campos = Object.keys(data);
  const resultado = await withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE personal SET ${campos.map((c, i) => `${c} = $${i + 1}`).join(', ')}
        WHERE id_personal = $${campos.length + 1} RETURNING id_usuario`,
      [...campos.map((c) => data[c]), idPersonal],
    );
    const idUsuario = r.rows[0].id_usuario;
    // Finanzas: al definir el porcentaje se completan SOLO las visitas suyas que estaban «sin definir» (las demás ya están congeladas).
    if (data.porcentaje_pago != null) await completarMontos(client, idPersonal, data.porcentaje_pago);
    if (data.estado && idUsuario) {
      await client.query('UPDATE usuario SET estado = $1 WHERE id_usuario = $2',
        [data.estado === 'Inactivo' ? 'Inactivo' : 'Activo', idUsuario]);
      // Desactivar cierra sus sesiones (y reactivar no las resucita: la versión ya subió).
      if (data.estado === 'Inactivo') await revocarSesiones(idUsuario, client);
    }
    return { fila: await obtener(idPersonal, client), idUsuario };
  });
  if (resultado.idUsuario) invalidarSesion(resultado.idUsuario);
  return resultado.fila;
}

/**
 * Calificaciones de los clientes (solo lectura): resumen por profesional (promedio y total)
 * y las últimas 200 calificaciones con su comentario. Cada una pertenece al profesional que atendió la cita.
 */
export async function calificaciones() {
  const resumen = await query(
    `SELECT p.id_personal, p.nombres || ' ' || p.apellidos AS profesional, p.cargo,
            count(k.id_calificacion)::int AS total,
            round(avg(k.puntaje)::numeric, 1)::float AS promedio
       FROM personal p
       LEFT JOIN cita c ON c.id_personal = p.id_personal
       LEFT JOIN calificacion k ON k.id_cita = c.id_cita
      GROUP BY p.id_personal ORDER BY (count(k.id_calificacion) = 0), avg(k.puntaje) DESC NULLS LAST, p.nombres`);
  const items = await query(
    `SELECT k.id_calificacion, k.id_cita, k.puntaje, k.comentario, k.fecha,
            c.id_personal, p.nombres || ' ' || p.apellidos AS profesional,
            s.nombre AS servicio, m.nombre AS mascota, u.nombres || ' ' || u.apellidos AS cliente
       FROM calificacion k
       JOIN cita c ON c.id_cita = k.id_cita
       JOIN personal p ON p.id_personal = c.id_personal
       JOIN servicio s ON s.id_servicio = c.id_servicio
       JOIN mascota m ON m.id_mascota = c.id_mascota
       JOIN usuario u ON u.id_usuario = k.id_usuario
      ORDER BY k.fecha DESC LIMIT 200`);
  const g = await query('SELECT count(*)::int AS total, round(avg(puntaje)::numeric, 1)::float AS promedio FROM calificacion');
  return { total: g.rows[0].total, promedio: g.rows[0].promedio, profesionales: resumen.rows, calificaciones: items.rows };
}
