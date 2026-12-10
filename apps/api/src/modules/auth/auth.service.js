import crypto from 'node:crypto';
import { query, withTransaction } from '../../config/db.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { signToken } from '../../utils/jwt.js';
import { AppError } from '../../utils/AppError.js';
import { logSecurityEvent } from '../../utils/logger.js';

const RESET_TTL_MIN = 30; // minutos de validez del enlace de recuperación
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

// Columnas públicas de USUARIO (nunca contrasena_hash).
const PUBLIC_COLS = `id_usuario, tipo_documento, numero_documento, nombres, apellidos,
  correo, telefono, direccion, ciudad, rol, autoriza_datos, fecha_registro, estado`;

export async function register(data) {
  if (data.autoriza_datos !== true) {
    throw AppError.negocio('CONSENTIMIENTO_REQUERIDO',
      'Debe autorizar el tratamiento de datos personales (Ley 1581 de 2012)');
  }

  // Unicidad previa (además de la restricción en BD) para un mensaje claro.
  const dup = await query(
    'SELECT 1 FROM usuario WHERE correo = $1 OR numero_documento = $2',
    [data.correo, data.numero_documento],
  );
  if (dup.rowCount > 0) {
    throw AppError.conflicto('El correo o el documento ya están registrados');
  }

  const hash = await hashPassword(data.contrasena);
  const result = await query(
    `INSERT INTO usuario
       (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
        direccion, ciudad, contrasena_hash, rol, autoriza_datos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Cliente',$10)
     RETURNING ${PUBLIC_COLS}`,
    [data.tipo_documento, data.numero_documento, data.nombres, data.apellidos,
     data.correo, data.telefono, data.direccion, data.ciudad, hash, data.autoriza_datos],
  );
  const usuario = result.rows[0];
  return { usuario, token: signToken(usuario) };
}

export async function login({ correo, contrasena }) {
  const result = await query(
    `SELECT ${PUBLIC_COLS}, contrasena_hash FROM usuario WHERE correo = $1`,
    [correo],
  );
  const row = result.rows[0];
  // Mismo error para "no existe" y "clave incorrecta": no revelar cuál.
  if (!row) {
    logSecurityEvent('login_fallido', { correo, motivo: 'usuario_inexistente' });
    throw AppError.noAutenticado();
  }

  const ok = await verifyPassword(contrasena, row.contrasena_hash);
  if (!ok) {
    logSecurityEvent('login_fallido', { correo, motivo: 'clave_incorrecta' });
    throw AppError.noAutenticado();
  }
  if (row.estado !== 'Activo') {
    logSecurityEvent('login_fallido', { correo, motivo: 'cuenta_inactiva' });
    throw AppError.noAutenticado('La cuenta está inactiva');
  }

  const { contrasena_hash, ...usuario } = row;
  return { usuario, token: signToken(usuario) };
}

export async function getById(id) {
  const result = await query(`SELECT ${PUBLIC_COLS} FROM usuario WHERE id_usuario = $1`, [id]);
  if (result.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return result.rows[0];
}

/**
 * Solicita recuperación: genera un token de un solo uso, guarda solo su hash y
 * su caducidad. Responde igual exista o no la cuenta (no revela si el correo
 * está registrado). Devuelve el token en claro SOLO fuera de producción, para
 * poder probar sin servicio de correo; en producción se enviaría por email.
 */
export async function solicitarReset(correo) {
  const u = await query(`SELECT id_usuario FROM usuario WHERE correo = $1 AND estado = 'Activo'`, [correo]);
  if (u.rowCount === 0) {
    logSecurityEvent('reset_solicitado', { correo, resultado: 'sin_cuenta' });
    return { tokenDev: null };
  }
  const idUsuario = u.rows[0].id_usuario;
  const token = crypto.randomBytes(32).toString('hex'); // 64 hex = secreto en claro
  const tokenHash = sha256(token);
  await query(
    `INSERT INTO password_reset (id_usuario, token_hash, expira_en)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval)`,
    [idUsuario, tokenHash, RESET_TTL_MIN],
  );
  logSecurityEvent('reset_solicitado', { idUsuario, resultado: 'emitido' });
  // En un entorno real aquí se enviaría el enlace por correo (no se expone en la respuesta).
  return { tokenDev: process.env.NODE_ENV === 'production' ? null : token };
}

/**
 * Restablece la contraseña a partir de un token válido (no usado, no vencido).
 * El token se consume (usado=true) de forma atómica junto con el cambio de clave.
 */
export async function restablecer(token, nuevaContrasena) {
  const tokenHash = sha256(token);
  return withTransaction(async (client) => {
    const r = await client.query(
      `SELECT id_reset, id_usuario, usado, expira_en
         FROM password_reset WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const reset = r.rows[0];
    if (!reset || reset.usado || new Date(reset.expira_en) < new Date()) {
      logSecurityEvent('reset_invalido', { motivo: !reset ? 'inexistente' : reset.usado ? 'usado' : 'vencido' });
      throw AppError.negocio('TOKEN_INVALIDO', 'El enlace de recuperación no es válido o ha expirado');
    }
    const hash = await hashPassword(nuevaContrasena);
    await client.query(`UPDATE usuario SET contrasena_hash = $1 WHERE id_usuario = $2`, [hash, reset.id_usuario]);
    await client.query(`UPDATE password_reset SET usado = TRUE WHERE id_reset = $1`, [reset.id_reset]);
    // Invalida cualquier otro token pendiente del mismo usuario.
    await client.query(
      `UPDATE password_reset SET usado = TRUE WHERE id_usuario = $1 AND usado = FALSE`,
      [reset.id_usuario],
    );
    logSecurityEvent('reset_completado', { idUsuario: reset.id_usuario });
    return { ok: true };
  });
}

/** Actualiza los datos de contacto del usuario autenticado. */
export async function actualizarPerfil(id, data) {
  const campos = Object.keys(data);
  const sets = campos.map((c, i) => `${c} = $${i + 1}`);
  const r = await query(
    `UPDATE usuario SET ${sets.join(', ')} WHERE id_usuario = $${campos.length + 1} RETURNING ${PUBLIC_COLS}`,
    [...campos.map((c) => data[c]), id],
  );
  if (r.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return r.rows[0];
}
