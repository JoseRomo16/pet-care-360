import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { exigir as exigirConsentimiento } from '../consentimientos/consentimientos.service.js';
import { accesoSalud } from '../salud/acceso.js';
import { vacunasInformadas } from '../salud/salud.service.js';
import { estadoVacuna, unirVacunas } from '../salud/vacunas.js';

const COLS = `id_mascota, id_usuario, nombre, especie, raza, sexo, fecha_nacimiento,
  peso_kg, color, esterilizado, condiciones_medicas, fecha_registro, estado`;

export async function crear(idUsuario, data) {
  await exigirConsentimiento(idUsuario, 'datos_mascota',
    'Autoriza el tratamiento de los datos de salud de tu mascota para poder registrarla.');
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

// ── Historial de salud ──────────────────────────────────────────────────────
export { estadoVacuna };

/**
 * Tratamientos, curva de peso y vacunas (última aplicación de cada una, unidas con las que informó el propietario). Quién la lee
 * y cuánto lo decide `accesoSalud`: con alcance 'cuidados' (personal que no es veterinario) todo viaja vacío.
 */
export async function historial(user, idMascota) {
  const { alcance } = await accesoSalud(user, idMascota);
  if (alcance !== 'completo') return { alcance, tratamientos: [], pesos: [], vacunas: [], vacunas_sin_fecha: [] };
  const [r, informadas] = await Promise.all([query(
    `SELECT t.id_tratamiento, t.id_cita, c.fecha, s.nombre AS servicio, s.categoria,
            p.nombres || ' ' || p.apellidos AS profesional,
            t.tipo_tratamiento, t.descripcion, t.medicamentos, t.dosis, t.recomendaciones,
            t.proximo_control, t.peso_kg
       FROM tratamiento t
       JOIN cita c     ON c.id_cita = t.id_cita
       JOIN servicio s ON s.id_servicio = c.id_servicio
       JOIN personal p ON p.id_personal = c.id_personal
      WHERE c.id_mascota = $1
      ORDER BY c.fecha DESC, c.hora_inicio DESC, t.id_tratamiento DESC`,
    [idMascota],
  ), vacunasInformadas(idMascota)]);
  // NUMERIC llega como texto desde pg; aquí se entrega como número (para graficar).
  const tratamientos = r.rows.map((t) => ({ ...t, peso_kg: t.peso_kg == null ? null : Number(t.peso_kg) }));

  const pesos = tratamientos
    .filter((t) => t.peso_kg != null)
    .map((t) => ({ fecha: t.fecha, peso_kg: t.peso_kg }))
    .reverse(); // ascendente por fecha

  const { vacunas, sinFecha } = unirVacunas(tratamientos, informadas);
  return { alcance, tratamientos, pesos, vacunas, vacunas_sin_fecha: sinFecha };
}

/**
 * Vacunas VENCIDAS de las mascotas activas del cliente (dos consultas para todas): alimenta la tarjeta «Vacuna vencida» del
 * Inicio. Misma regla que el historial de cada mascota (las que no tienen fecha de aplicación solo se ven en la ficha). Solo lo
 * suyo: nunca mascotas de otro cliente.
 */
export async function vacunasPendientes(idUsuario) {
  const [mascotas, tratamientos, informadas] = await Promise.all([
    query(`SELECT id_mascota, nombre FROM mascota WHERE id_usuario = $1 AND estado = 'Activa' ORDER BY id_mascota`, [idUsuario]),
    query(
      `SELECT m.id_mascota, t.id_tratamiento, c.fecha, s.nombre AS servicio,
              t.tipo_tratamiento, t.medicamentos, t.proximo_control
         FROM mascota m
         JOIN cita c ON c.id_mascota = m.id_mascota
         JOIN tratamiento t ON t.id_cita = c.id_cita
         JOIN servicio s ON s.id_servicio = c.id_servicio
        WHERE m.id_usuario = $1 AND m.estado = 'Activa'
        ORDER BY c.fecha DESC, c.hora_inicio DESC, t.id_tratamiento DESC`,
      [idUsuario],
    ),
    query(
      `SELECT v.* FROM vacuna_registro v JOIN mascota m ON m.id_mascota = v.id_mascota
        WHERE m.id_usuario = $1 AND m.estado = 'Activa' AND v.retirada_en IS NULL`,
      [idUsuario],
    ),
  ]);
  const hoy = ahoraNegocio().fecha;
  return mascotas.rows.flatMap(({ id_mascota: id, nombre }) => {
    const suyas = (r) => r.rows.filter((x) => x.id_mascota === id);
    return unirVacunas(suyas(tratamientos), suyas(informadas), hoy).vacunas
      .filter((v) => v.estado === 'Vencida')
      .map((v) => ({ id_mascota: id, mascota: nombre, vacuna: v.nombre, aplicada: v.aplicada, proxima: v.proxima }));
  });
}

/**
 * Búsqueda del administrador para agendar una cita a nombre de un cliente: por nombre de la mascota, del propietario o
 * correo del propietario. Devuelve lo mínimo para elegir (sin teléfono ni correo) y como máximo 20 coincidencias de
 * mascotas activas de cuentas activas.
 */
export async function buscarParaAdmin(texto) {
  const patron = `%${String(texto).trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const r = await query(
    `SELECT m.id_mascota, m.nombre, m.especie, m.raza, u.nombres || ' ' || u.apellidos AS propietario, u.ciudad
       FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE m.estado = 'Activa' AND u.estado = 'Activo' AND u.rol = 'Cliente'
        AND (m.nombre ILIKE $1 OR (u.nombres || ' ' || u.apellidos) ILIKE $1 OR u.correo ILIKE $1)
      ORDER BY u.nombres, u.apellidos, m.nombre LIMIT 20`,
    [patron],
  );
  return r.rows;
}
