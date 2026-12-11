import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/password.js';

const COLS = `p.id_personal, p.id_empresa, p.numero_documento, p.nombres, p.apellidos, p.cargo,
  p.tarjeta_profesional, p.telefono, p.correo, p.zona_cobertura, p.estado,
  (p.id_usuario IS NOT NULL) AS tiene_cuenta`;

async function obtener(idPersonal, db = { query }) {
  const r = await db.query(`SELECT ${COLS} FROM personal p WHERE p.id_personal = $1`, [idPersonal]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Profesional no encontrado');
  return r.rows[0];
}

export async function listar() {
  const r = await query(`SELECT ${COLS} FROM personal p ORDER BY p.estado, p.nombres, p.apellidos`);
  return r.rows;
}

/** Crea la ficha y, opcionalmente, su cuenta de acceso (rol Personal) en una transacción. */
export async function crear(data) {
  const { cuenta, ...ficha } = data;
  if (cuenta && cuenta.autoriza_datos !== true) {
    throw AppError.negocio('CONSENTIMIENTO_REQUERIDO',
      'El profesional debe autorizar el tratamiento de datos personales (Ley 1581 de 2012)');
  }

  const dup = await query(
    `SELECT 1 FROM personal WHERE numero_documento = $1 OR correo = $2
     UNION ALL
     SELECT 1 FROM usuario WHERE $3::boolean AND (numero_documento = $1 OR correo = $2)`,
    [ficha.numero_documento, ficha.correo, !!cuenta],
  );
  if (dup.rowCount > 0) throw AppError.conflicto('El documento o el correo ya están registrados');

  const hash = cuenta ? await hashPassword(cuenta.contrasena) : null;

  return withTransaction(async (client) => {
    let idUsuario = null;
    if (cuenta) {
      const u = await client.query(
        `INSERT INTO usuario (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
                              direccion, ciudad, contrasena_hash, rol, autoriza_datos)
         VALUES ('CC',$1,$2,$3,$4,$5,$6,$7,$8,'Personal',TRUE) RETURNING id_usuario`,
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
    return obtener(r.rows[0].id_personal, client);
  });
}

/** Edita la ficha; el estado se sincroniza con la cuenta enlazada (Inactivo ⇒ no inicia sesión). */
export async function actualizar(idPersonal, data) {
  await obtener(idPersonal);
  const campos = Object.keys(data);
  return withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE personal SET ${campos.map((c, i) => `${c} = $${i + 1}`).join(', ')}
        WHERE id_personal = $${campos.length + 1} RETURNING id_usuario`,
      [...campos.map((c) => data[c]), idPersonal],
    );
    const idUsuario = r.rows[0].id_usuario;
    if (data.estado && idUsuario) {
      await client.query('UPDATE usuario SET estado = $1 WHERE id_usuario = $2',
        [data.estado === 'Inactivo' ? 'Inactivo' : 'Activo', idUsuario]);
    }
    return obtener(idPersonal, client);
  });
}
