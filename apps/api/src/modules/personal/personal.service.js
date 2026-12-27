import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import crypto from 'node:crypto';
import { hashPassword } from '../../utils/password.js';
import { env } from '../../config/env.js';
import { correoDisponible } from '../../mail/transporte.js';
import { enviarActivacion, exigirUnicos, solicitarReset } from '../auth/auth.service.js';
import { invalidarSesion, revocarSesiones } from '../../utils/sesiones.js';

const COLS = `p.id_personal, p.id_empresa, p.numero_documento, p.nombres, p.apellidos, p.cargo,
  p.tarjeta_profesional, p.telefono, p.correo, p.zona_cobertura, p.estado,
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
  const { cuenta, ...ficha } = data;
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
         VALUES ('CC',$1,$2,$3,$4,$5,$6,$7,$8,'Personal',TRUE,FALSE,TRUE) RETURNING id_usuario`,
        [ficha.numero_documento, ficha.nombres, ficha.apellidos, ficha.correo, ficha.telefono,
         cuenta.direccion, cuenta.ciudad, hash],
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
export async function actualizar(idPersonal, data) {
  await obtener(idPersonal);
  const campos = Object.keys(data);
  const resultado = await withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE personal SET ${campos.map((c, i) => `${c} = $${i + 1}`).join(', ')}
        WHERE id_personal = $${campos.length + 1} RETURNING id_usuario`,
      [...campos.map((c) => data[c]), idPersonal],
    );
    const idUsuario = r.rows[0].id_usuario;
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
