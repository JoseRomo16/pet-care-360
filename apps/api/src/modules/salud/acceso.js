import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';

/** Días que un profesional conserva el acceso a la historia después de la visita (plan de historial médico, §7). */
export const DIAS_ACCESO_TRAS_VISITA = 30;
export const VETERINARIO = 'Médico veterinario';

const NO_ENCONTRADA = 'Mascota no encontrada';

/**
 * ÚNICA definición de quién puede leer la salud de una mascota y cuánto:
 *  · Cliente → solo si es suya: 'completo'.
 *  · Administrador → 'completo' (solo lectura; no crea ni verifica).
 *  · Personal → con una cita suya con la mascota ya confirmada (Confirmada, Realizada o No atendida: nunca Programada, Cancelada
 *    ni «Pendiente de pago») y hasta 30 días después de la visita. El médico veterinario, 'completo'; cualquier otro cargo,
 *    'cuidados': solo alergias y condiciones, sin tratamientos, vacunas ni medicamentos.
 * Sin acceso o inexistente → 404 (no se revela que existe).
 */
export async function accesoSalud(user, idMascota, db = { query }) {
  if (user.rol === 'Personal') {
    const r = await db.query(
      `SELECT p.id_personal, p.cargo FROM cita c JOIN personal p ON p.id_personal = c.id_personal
        WHERE c.id_mascota = $1 AND p.id_usuario = $2
          AND c.estado IN ('Confirmada','Realizada','No atendida') AND c.fecha + $3::int >= $4::date
        LIMIT 1`,
      [idMascota, user.id, DIAS_ACCESO_TRAS_VISITA, ahoraNegocio().fecha],
    );
    if (r.rowCount === 0) throw AppError.noEncontrado(NO_ENCONTRADA);
    const { id_personal: idPersonal, cargo } = r.rows[0];
    return { alcance: cargo === VETERINARIO ? 'completo' : 'cuidados', idPersonal };
  }
  const r = user.rol === 'Cliente'
    ? await db.query('SELECT 1 FROM mascota WHERE id_mascota = $1 AND id_usuario = $2', [idMascota, user.id])
    : await db.query('SELECT 1 FROM mascota WHERE id_mascota = $1', [idMascota]);
  if (r.rowCount === 0) throw AppError.noEncontrado(NO_ENCONTRADA);
  return { alcance: 'completo', idPersonal: null };
}

/**
 * Alergias y condiciones vigentes para la ficha de UNA cita (información de seguridad de quien entra a la casa). A diferencia de la
 * historia completa, también con la visita Programada, igual que el texto libre `condiciones_medicas`. `null` = no corresponde
 * mostrarlas (cita cancelada o de hace más de 30 días): la web no debe leerlo como «no tiene».
 */
export async function condicionesParaCita(user, cita) {
  if (user.rol === 'Personal') {
    const limite = new Date(Date.parse(`${ahoraNegocio().fecha}T00:00:00Z`) - DIAS_ACCESO_TRAS_VISITA * 86400000).toISOString().slice(0, 10);
    if (cita.estado === 'Cancelada' || String(cita.fecha).slice(0, 10) < limite) return null;
  }
  const r = await query(
    `SELECT tipo, descripcion, origen FROM condicion_mascota WHERE id_mascota = $1 AND activa ORDER BY tipo, id_condicion`,
    [cita.id_mascota],
  );
  return r.rows;
}
