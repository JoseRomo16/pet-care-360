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
 * La API no permite agendar horas ya iniciadas, por eso se inserta directamente, a las 00:00: la agenda marca
 * «Siguiente» (y con ella el botón «Voy en camino») a la PRIMERA visita abierta del día por hora, y ninguna otra
 * prueba usa las 00:00 de hoy (`citaConfirmadaEn` con minutos nunca empieza antes de las 00:01). Así esta visita es
 * la primera a cualquier hora en que se corra la suite, aunque otras pruebas hayan creado visitas relativas a «ahora».
 */
export async function citaConfirmadaDeHoy(idMascota: number, direccion: string): Promise<number> {
  // Las que dejaron corridas anteriores sobre la misma base siguen abiertas a la misma hora y podrían salir primero.
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_personal = 1 AND hora_inicio = '00:00' AND estado IN ('Programada', 'Confirmada')
                AND fecha = (now() AT TIME ZONE 'America/Bogota')::date`)
  const [c] = await sql<{ id_cita: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1, 1, 1, (now() AT TIME ZONE 'America/Bogota')::date, '00:00', '00:30', $2, 'Confirmada')
     RETURNING id_cita`, [idMascota, direccion])
  return c.id_cita
}

const AHORA_BOGOTA = `(now() AT TIME ZONE 'America/Bogota')`

/**
 * Hora de fin (TIME) de una visita de 30 minutos que empieza a `inicio` (expresión SQL de tipo TIME).
 * `TIME + interval` da la vuelta a medianoche: una visita que empieza a las 23:45 terminaría a las 00:15 y violaría
 * el CHECK `cita_horas` (hora_fin > hora_inicio). Desde las 23:30 se acota a las 23:59:59, que siempre es mayor
 * que cualquier inicio (los inicios son minutos exactos, como mucho 23:59:00).
 */
export const finDeTreintaMinutos = (inicio: string) =>
  `(CASE WHEN ${inicio} <= time '23:29' THEN ${inicio} + interval '30 minutes' ELSE time '23:59:59' END)`

/**
 * Subconsulta (fecha, ini, fin) de una visita de 30 minutos que empieza `minutos` minutos después de `ahora`
 * (timestamp en hora de Bogotá; negativo = empezó hace rato). La fecha puede ser ayer o mañana si el desplazamiento
 * cruza la medianoche. El inicio nunca es antes de las 00:01 (las 00:00 de hoy las reserva `citaConfirmadaDeHoy`).
 * `ahora` y `minutos` son expresiones SQL: la prueba de horas las sustituye para simular el reloj.
 */
export const ventanaRelativa = (ahora: string, minutos: string) =>
  `SELECT ts::date AS fecha, ini, ${finDeTreintaMinutos('ini')} AS fin
   FROM (SELECT ts, GREATEST(date_trunc('minute', ts)::time, time '00:01') AS ini
         FROM (SELECT ${ahora} + (${minutos} || ' minutes')::interval AS ts) a) b`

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
         VALUES ($1, 1, 1, $3::date, $4::time, ${finDeTreintaMinutos('$4::time')}, $2, 'Confirmada') RETURNING id_cita`
      : `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
         SELECT $1, 1, 1, v.fecha, v.ini, v.fin, $2, 'Confirmada' FROM (${ventanaRelativa(AHORA_BOGOTA, '$3')}) v
         RETURNING id_cita`,
    o.fecha ? [idMascota, direccion, o.fecha, o.hora ?? '09:00'] : [idMascota, direccion, String(o.minutos ?? 0)])
  return c.id_cita
}

/** Deja de recibir visitas un profesional creado por una prueba (ficha y cuenta inactivas): no debe afectar a las demás. */
export async function retirarProfesional(idPersonal: number) {
  await sql(`UPDATE usuario SET estado = 'Inactivo' WHERE id_usuario IN (SELECT id_usuario FROM personal WHERE id_personal = $1)`, [idPersonal])
  await sql(`UPDATE personal SET estado = 'Inactivo' WHERE id_personal = $1`, [idPersonal])
}
