import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { exigir as exigirConsentimiento } from '../consentimientos/consentimientos.service.js';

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
const ES_VACUNA = /vacun/i;
const DIAS_POR_VENCER = 30;
const ORDEN_ESTADO_VACUNA = { Vencida: 0, 'Por vencer': 1, 'Al día': 2, 'Sin refuerzo': 3 };

/** 'YYYY-MM-DD' + n días (aritmética de calendario, sin zona horaria). */
function sumarDias(fecha, n) {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Estado del refuerzo de una vacuna respecto a hoy (zona del negocio). */
export function estadoVacuna(proxima, hoy = ahoraNegocio().fecha) {
  if (!proxima) return 'Sin refuerzo';
  if (proxima < hoy) return 'Vencida';
  if (proxima <= sumarDias(hoy, DIAS_POR_VENCER)) return 'Por vencer';
  return 'Al día';
}

/**
 * Verifica que el usuario pueda leer la historia de la mascota:
 * Cliente → dueño; Personal → tiene al menos una cita con ella; Administrador → todas.
 * Si no existe o no tiene acceso → 404 (no se revela que existe).
 */
async function exigirAccesoHistorial(user, idMascota) {
  let r;
  if (user.rol === 'Cliente') {
    r = await query('SELECT 1 FROM mascota WHERE id_mascota = $1 AND id_usuario = $2', [idMascota, user.id]);
  } else if (user.rol === 'Personal') {
    r = await query(
      `SELECT 1 FROM cita c JOIN personal p ON p.id_personal = c.id_personal
        WHERE c.id_mascota = $1 AND p.id_usuario = $2 AND c.estado <> 'Pendiente de pago' LIMIT 1`,
      [idMascota, user.id],
    );
  } else {
    r = await query('SELECT 1 FROM mascota WHERE id_mascota = $1', [idMascota]);
  }
  if (r.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
}

/** Tratamientos, curva de peso y vacunas (última aplicación de cada una) de la mascota. */
export async function historial(user, idMascota) {
  await exigirAccesoHistorial(user, idMascota);
  const r = await query(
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
  );
  // NUMERIC llega como texto desde pg; aquí se entrega como número (para graficar).
  const tratamientos = r.rows.map((t) => ({ ...t, peso_kg: t.peso_kg == null ? null : Number(t.peso_kg) }));

  const pesos = tratamientos
    .filter((t) => t.peso_kg != null)
    .map((t) => ({ fecha: t.fecha, peso_kg: t.peso_kg }))
    .reverse(); // ascendente por fecha

  return { tratamientos, pesos, vacunas: vacunasDeTratamientos(tratamientos, ahoraNegocio().fecha) };
}

/**
 * Vacunas de una mascota a partir de sus tratamientos (del más reciente al más antiguo): el tipo de tratamiento o el servicio
 * mencionan "vacun". La primera aparición de cada nombre es su última aplicación. Lo urgente va primero
 * (Vencida, Por vencer, Al día, Sin refuerzo; luego por próxima fecha).
 */
function vacunasDeTratamientos(tratamientos, hoy) {
  const vistas = new Set();
  const vacunas = [];
  for (const t of tratamientos) {
    if (!ES_VACUNA.test(t.tipo_tratamiento) && !ES_VACUNA.test(t.servicio)) continue;
    const nombre = ES_VACUNA.test(t.tipo_tratamiento) ? t.tipo_tratamiento : (t.medicamentos || t.tipo_tratamiento);
    const clave = nombre.trim().toLowerCase();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    vacunas.push({
      id_tratamiento: t.id_tratamiento,
      nombre,
      aplicada: t.fecha,
      proxima: t.proximo_control,
      estado: estadoVacuna(t.proximo_control, hoy),
    });
  }
  vacunas.sort((a, b) => (ORDEN_ESTADO_VACUNA[a.estado] - ORDEN_ESTADO_VACUNA[b.estado])
    || String(a.proxima ?? '').localeCompare(String(b.proxima ?? '')));
  return vacunas;
}

/**
 * Vacunas VENCIDAS de las mascotas activas del cliente (una sola consulta para todas): alimenta la tarjeta «Vacuna vencida» del
 * Inicio. Misma regla que el historial de cada mascota. Solo lo suyo: nunca mascotas de otro cliente.
 */
export async function vacunasPendientes(idUsuario) {
  const r = await query(
    `SELECT m.id_mascota, m.nombre AS mascota, t.id_tratamiento, c.fecha, s.nombre AS servicio,
            t.tipo_tratamiento, t.medicamentos, t.proximo_control
       FROM mascota m
       JOIN cita c ON c.id_mascota = m.id_mascota
       JOIN tratamiento t ON t.id_cita = c.id_cita
       JOIN servicio s ON s.id_servicio = c.id_servicio
      WHERE m.id_usuario = $1 AND m.estado = 'Activa'
      ORDER BY m.id_mascota, c.fecha DESC, c.hora_inicio DESC, t.id_tratamiento DESC`,
    [idUsuario],
  );
  const porMascota = new Map();
  for (const t of r.rows) {
    if (!porMascota.has(t.id_mascota)) porMascota.set(t.id_mascota, { mascota: t.mascota, tratamientos: [] });
    porMascota.get(t.id_mascota).tratamientos.push(t);
  }
  const hoy = ahoraNegocio().fecha;
  const pendientes = [];
  for (const [id, { mascota, tratamientos }] of porMascota) {
    for (const v of vacunasDeTratamientos(tratamientos, hoy)) {
      if (v.estado === 'Vencida') pendientes.push({ id_mascota: id, mascota, vacuna: v.nombre, aplicada: v.aplicada, proxima: v.proxima });
    }
  }
  return pendientes;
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
