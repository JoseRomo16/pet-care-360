import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const COLS = `id_mascota, id_usuario, nombre, especie, raza, sexo, fecha_nacimiento,
  peso_kg, color, esterilizado, condiciones_medicas, fecha_registro, estado`;

export async function crear(idUsuario, data) {
  const result = await query(
    `INSERT INTO mascota
       (id_usuario, nombre, especie, raza, sexo, fecha_nacimiento, peso_kg, color,
        esterilizado, condiciones_medicas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING ${COLS}`,
    [idUsuario, data.nombre, data.especie, data.raza ?? null, data.sexo,
     data.fecha_nacimiento ?? null, data.peso_kg ?? null, data.color ?? null,
     data.esterilizado ?? false, data.condiciones_medicas ?? null],
  );
  return result.rows[0];
}

export async function listarDeUsuario(idUsuario) {
  const result = await query(
    `SELECT ${COLS} FROM mascota WHERE id_usuario = $1 ORDER BY id_mascota`,
    [idUsuario],
  );
  return result.rows;
}

/** Devuelve la mascota si pertenece al usuario; si no existe o es ajena → 404. */
export async function obtenerPropia(idUsuario, idMascota) {
  const result = await query(
    `SELECT ${COLS} FROM mascota WHERE id_mascota = $1 AND id_usuario = $2`,
    [idMascota, idUsuario],
  );
  if (result.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  return result.rows[0];
}

export async function actualizar(idUsuario, idMascota, data) {
  await obtenerPropia(idUsuario, idMascota); // valida pertenencia

  const campos = [];
  const valores = [];
  let i = 1;
  for (const [k, v] of Object.entries(data)) {
    campos.push(`${k} = $${i++}`);
    valores.push(v);
  }
  valores.push(idMascota, idUsuario);
  const result = await query(
    `UPDATE mascota SET ${campos.join(', ')}
     WHERE id_mascota = $${i++} AND id_usuario = $${i}
     RETURNING ${COLS}`,
    valores,
  );
  return result.rows[0];
}

/** Baja lógica: estado = Inactiva. */
export async function darDeBaja(idUsuario, idMascota) {
  await obtenerPropia(idUsuario, idMascota);
  await query(
    `UPDATE mascota SET estado = 'Inactiva' WHERE id_mascota = $1 AND id_usuario = $2`,
    [idMascota, idUsuario],
  );
}
