import { expect, test } from '@playwright/test'
import { textoInstante, textoLimite } from '../src/lib/citas'

/**
 * El plazo para cancelar o reprogramar: solo la hora si vence HOY; si es otro día, se dice cuál. «Hoy» es el de Colombia,
 * no el del equipo que muestra la página. Se llama a la función con un «ahora» fijo: no depende de cuándo se corra.
 */
const ahora = (fechaHora: string) => Date.parse(`${fechaHora}:00-05:00`)
const instante = (fechaHora: string) => new Date(ahora(fechaHora)).toISOString()
const limpio = (t: string) => t.replace(/\s+/g, ' ') // «p. m.» lleva espacios de no separación

test('vence hoy: solo la hora', () => {
  expect(limpio(textoInstante(instante('2026-12-30T14:00'), ahora('2026-12-30T09:00')))).toBe('las 2:00 p. m.')
})

test('vence mañana: «mañana»', () => {
  expect(limpio(textoInstante(instante('2026-12-31T14:00'), ahora('2026-12-30T09:00')))).toBe('mañana, 2:00 p. m.')
})

test('vence otro día: con la fecha, aunque sea el mismo día de la cita', () => {
  // Cita el 2 de enero a las 4:00 p. m., vista el 30 de diciembre.
  expect(limpio(textoLimite('2027-01-02', '16:00', 120, ahora('2026-12-30T09:00')))).toBe('el sábado 2 de enero, 2:00 p. m.')
})

test('un plazo que ya pasó otro día también lleva la fecha', () => {
  expect(limpio(textoInstante(instante('2026-12-29T14:00'), ahora('2026-12-30T09:00')))).toBe('el martes 29 de diciembre, 2:00 p. m.')
})

test('el día es el de Colombia: a las 11:30 p. m. todavía es hoy (en UTC ya es mañana)', () => {
  const casiMedianoche = ahora('2026-12-30T23:30')
  expect(limpio(textoInstante(instante('2026-12-30T23:45'), casiMedianoche))).toBe('las 11:45 p. m.')
  expect(limpio(textoInstante(instante('2026-12-31T00:15'), casiMedianoche))).toBe('mañana, 12:15 a. m.')
})
