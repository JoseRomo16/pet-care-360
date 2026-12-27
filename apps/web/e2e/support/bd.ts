import pg from 'pg'
import { E2E_DB_URL } from './entorno'

/** Ejecuta SQL contra la base E2E aislada (solo para preparar escenarios que la UI no puede fabricar, como «una cita de hoy»). */
export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(texto: string, valores: unknown[] = []) {
  const c = new pg.Client({ connectionString: E2E_DB_URL })
  await c.connect()
  try { return (await c.query<T>(texto, valores)).rows } finally { await c.end() }
}

/**
 * Cita CONFIRMADA de hoy (zona America/Bogota) del veterinario Carlos (id_personal 1) para la mascota dada.
 * La API no permite agendar horas ya iniciadas, por eso se inserta directamente, a una hora temprana
 * (fuera de la jornada ofrecida) para no chocar con las pruebas que agendan por la interfaz.
 */
export async function citaConfirmadaDeHoy(idMascota: number, direccion: string): Promise<number> {
  const [c] = await sql<{ id_cita: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1, 1, 1, (now() AT TIME ZONE 'America/Bogota')::date, '05:00', '05:30', $2, 'Confirmada')
     RETURNING id_cita`, [idMascota, direccion])
  return c.id_cita
}

const VERSION_LEGAL = async () =>
  (await import('../../../api/src/modules/consentimientos/versiones.js')).VERSIONES as Record<string, string>

/** Deja al usuario con los consentimientos obligatorios vigentes (el seed de demostración no los trae). */
export async function concederConsentimientos(idUsuario?: number) {
  const v = await VERSION_LEGAL()
  for (const tipo of ['terminos', 'datos_personales']) {
    await sql(
      `INSERT INTO consentimiento (id_usuario, tipo, version, aceptado, origen)
       SELECT id_usuario, $1, $2, TRUE, 'previo' FROM usuario WHERE ($3::int IS NULL OR id_usuario = $3)`,
      [tipo, v[tipo], idUsuario ?? null])
  }
}

/** Borra los consentimientos de un usuario para simular una versión legal nueva sin aceptar. */
export const quitarConsentimientos = (idUsuario: number) => sql('DELETE FROM consentimiento WHERE id_usuario = $1', [idUsuario])

/** Anota las condiciones médicas de la mascota (lo que el profesional debe ver antes de entrar). */
export const conCondiciones = (idMascota: number, texto: string) =>
  sql('UPDATE mascota SET condiciones_medicas = $2 WHERE id_mascota = $1', [idMascota, texto])

/**
 * Cita CONFIRMADA del veterinario Carlos que empieza dentro de `minutos` (zona America/Bogota; 0 = ya empezó, negativo = hace rato)
 * o, con `fecha`, ese día a la hora dada. Devuelve el id.
 */
export async function citaConfirmadaEn(idMascota: number, direccion: string, o: { minutos?: number; fecha?: string; hora?: string }): Promise<number> {
  const [c] = await sql<{ id_cita: number }>(
    o.fecha
      ? `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
         VALUES ($1, 1, 1, $3::date, $4::time, $4::time + interval '30 minutes', $2, 'Confirmada') RETURNING id_cita`
      : `WITH t AS (SELECT (now() AT TIME ZONE 'America/Bogota') + ($3 || ' minutes')::interval AS ts)
         INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
         SELECT $1, 1, 1, ts::date, date_trunc('minute', ts)::time, (date_trunc('minute', ts) + interval '30 minutes')::time, $2, 'Confirmada' FROM t
         RETURNING id_cita`,
    o.fecha ? [idMascota, direccion, o.fecha, o.hora ?? '09:00'] : [idMascota, direccion, String(o.minutos ?? 0)])
  return c.id_cita
}
