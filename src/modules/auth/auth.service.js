import { query } from '../../config/db.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { signToken } from '../../utils/jwt.js';
import { AppError } from '../../utils/AppError.js';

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
  if (!row) throw AppError.noAutenticado();

  const ok = await verifyPassword(contrasena, row.contrasena_hash);
  if (!ok) throw AppError.noAutenticado();
  if (row.estado !== 'Activo') throw AppError.noAutenticado('La cuenta está inactiva');

  const { contrasena_hash, ...usuario } = row;
  return { usuario, token: signToken(usuario) };
}

export async function getById(id) {
  const result = await query(`SELECT ${PUBLIC_COLS} FROM usuario WHERE id_usuario = $1`, [id]);
  if (result.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return result.rows[0];
}
