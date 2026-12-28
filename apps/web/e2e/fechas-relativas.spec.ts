import { expect, test } from '@playwright/test'
import { nombreFestivo } from '../../api/src/utils/festivos.js'
import { diaFuturo } from './support/api'
import { sql, ventanaRelativa } from './support/bd'

/**
 * Las pruebas E2E que preparan citas «relativas a ahora» o «dentro de N días» no deben depender de la hora ni del día en que
 * se corran. Aquí se simula el calendario y el reloj contra los mismos ayudantes que usan las pruebas de navegador:
 * - `ventanaRelativa`: inicio y fin de una visita de 30 min que empieza ahora+N; el fin NO puede cruzar la medianoche
 *   (violaría el CHECK cita_horas: hora_fin > hora_inicio). Fallaba con +45 entre las 22:45 y las 23:14, y con −90 entre
 *   la 01:00 y la 01:29, hora de Colombia.
 * - `diaFuturo`: el N-ésimo día atendible (sin festivos), distinto para cada N.
 */

type Fila = { ahora: string; minutos: number; fecha: string; ini: string; fin: string }

test('visitas relativas a «ahora»: el fin siempre es posterior al inicio, a cualquier minuto del día', async () => {
  // Cada minuto del día (1440) × desplazamientos 45 (cita próxima), −90 (cita pasada) y 0 (ya empezó).
  const filas = await sql<Fila>(
    `SELECT to_char(a.t, 'HH24:MI') AS ahora, d.m AS minutos, v.fecha::text AS fecha,
            to_char(v.ini, 'HH24:MI:SS') AS ini, to_char(v.fin, 'HH24:MI:SS') AS fin
     FROM (SELECT timestamp '2026-12-28 00:00' + make_interval(mins => g) AS t FROM generate_series(0, 1439) g) a
     CROSS JOIN (VALUES (45), (-90), (0)) d(m)
     CROSS JOIN LATERAL (${ventanaRelativa('a.t', 'd.m')}) v`)
  expect(filas).toHaveLength(1440 * 3)

  const violan = filas.filter((f) => f.fin <= f.ini)
  expect(violan, `filas que violarían cita_horas: ${JSON.stringify(violan.slice(0, 3))}`).toHaveLength(0)
  // Las 00:00 de hoy las reserva la visita de «voy en camino»: ninguna relativa empieza ahí.
  expect(filas.filter((f) => f.ini < '00:01:00')).toHaveLength(0)

  const por = (ahora: string, minutos: number) => filas.find((f) => f.ahora === ahora && f.minutos === minutos)
  const esperado: [string, number, string, string, string][] = [
    // ahora, minutos, fecha, inicio, fin
    ['00:10', 45, '2026-12-28', '00:55:00', '01:25:00'],
    ['00:10', -90, '2026-12-27', '22:40:00', '23:10:00'], // ayer
    ['01:15', 45, '2026-12-28', '02:00:00', '02:30:00'],
    ['01:15', -90, '2026-12-27', '23:45:00', '23:59:59'], // ayer, el fin se acota a la medianoche
    ['01:30', -90, '2026-12-28', '00:01:00', '00:31:00'], // empezaría a las 00:00: se corre un minuto
    ['05:30', 45, '2026-12-28', '06:15:00', '06:45:00'],
    ['05:30', -90, '2026-12-28', '04:00:00', '04:30:00'],
    ['12:00', 45, '2026-12-28', '12:45:00', '13:15:00'],
    ['12:00', -90, '2026-12-28', '10:30:00', '11:00:00'],
    ['19:30', 45, '2026-12-28', '20:15:00', '20:45:00'],
    ['19:30', -90, '2026-12-28', '18:00:00', '18:30:00'],
    ['23:00', 45, '2026-12-28', '23:45:00', '23:59:59'], // el fin se acota a la medianoche
    ['23:00', -90, '2026-12-28', '21:30:00', '22:00:00'],
    ['23:20', 45, '2026-12-29', '00:05:00', '00:35:00'], // mañana
  ]
  for (const [ahora, minutos, fecha, ini, fin] of esperado) {
    expect(por(ahora, minutos), `${ahora} ${minutos}`).toMatchObject({ fecha, ini, fin })
  }
})

test('diaFuturo(N): el N-ésimo día atendible, sin festivos y distinto para cada N', async () => {
  // El caso que falló en CI: desde el 28 de dic de 2026, hoy+14 = 11 de enero de 2027 (festivo de Reyes).
  expect(diaFuturo(13, '2026-12-28')).toBe('2027-01-12')
  expect(diaFuturo(14, '2026-12-28')).toBe('2027-01-13') // se salta el 1 y el 11 de enero
  expect(diaFuturo(15, '2026-12-28')).toBe('2027-01-14') // 14 y 15 NO caen en el mismo día
  // Sin festivos en el camino da hoy + N (los domingos sí se atienden).
  expect(diaFuturo(5, '2027-03-01')).toBe('2027-03-06')

  // Cada día de dic 2026 a ene 2028 como «hoy»: el resultado nunca es festivo, nunca es anterior a hoy+N y crece con N.
  const sumar = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
  const ns = [3, 10, 11, 13, 14, 15, 40]
  for (let i = 0; i < 400; i += 1) {
    const hoy = sumar('2026-12-01', i)
    const dias = ns.map((n) => diaFuturo(n, hoy))
    ns.forEach((n, k) => {
      expect(dias[k] >= sumar(hoy, n), `${hoy} +${n} = ${dias[k]}`).toBe(true)
      expect(nombreFestivo(dias[k]), `${hoy} +${n} = ${dias[k]} es festivo`).toBeNull()
    })
    for (let k = 1; k < dias.length; k += 1) expect(dias[k] > dias[k - 1], `${hoy}: ${ns[k - 1]}→${dias[k - 1]}, ${ns[k]}→${dias[k]}`).toBe(true)
  }
})
