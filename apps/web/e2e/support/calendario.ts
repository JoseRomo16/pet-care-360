import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Elige en pantalla (Agendar, Reprogramar o «Nueva cita») un día que de verdad tenga horas libres. Elegir «el botón n.º 12»
 * caía en festivos, en días llenos o en el mismo horario que ya tenía la cita, según la fecha en que se corriera la suite.
 *
 * Empieza en la posición `desde` de la tira (0 = hoy), sigue hasta el final y, si no hubo suerte, vuelve hacia atrás hasta
 * `piso` (2 por defecto: nunca hoy ni mañana, para no chocar con la anticipación mínima). Las pruebas piden `desde`
 * distintos para no competir por el mismo horario.
 *
 * - `excluirActual`: salta el día que ya venía elegido (al reprogramar, el de la cita).
 * - `excluirHoras`: etiquetas de horas que no sirven (la hora actual de la cita, por ejemplo).
 * - `minimo`: cuántas horas libres debe ofrecer el día.
 *
 * Devuelve las horas elegibles del día que quedó seleccionado.
 */
export async function elegirDia(
  ambito: Page | Locator,
  o: { desde?: number; piso?: number; minimo?: number; excluirActual?: boolean; excluirHoras?: string[] } = {},
): Promise<Locator> {
  const { desde = 2, piso = 2, minimo = 1, excluirActual = false, excluirHoras = [] } = o
  const dias = ambito.getByRole('group', { name: 'Día de la cita' }).getByRole('button')
  await expect(dias.first()).toBeVisible()
  const total = await dias.count()
  const orden = [
    ...Array.from({ length: Math.max(0, total - desde) }, (_, i) => desde + i),
    ...Array.from({ length: Math.max(0, Math.min(desde, total) - piso) }, (_, i) => Math.min(desde, total) - 1 - i),
  ]
  const actual = excluirActual
    ? await ambito.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"]').getAttribute('aria-label')
    : null

  let libres = ambito.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
  for (const h of excluirHoras) libres = libres.and(ambito.locator(`button:not([aria-label="${h}"])`))

  for (const i of orden) {
    const nombre = (await dias.nth(i).getAttribute('aria-label'))!
    if (nombre === actual) continue
    // El nombre del día es «lo que se ve, fecha completa»; la línea de horas libres nombra solo la fecha.
    const etiqueta = nombre.slice(nombre.indexOf(', ') + 2)
    await dias.nth(i).click()
    // Se espera a la respuesta de ESE día: la línea de horas libres lo nombra; si no hay, sale el aviso.
    const conHoras = ambito.getByText(new RegExp(`horarios? libres? para ${etiqueta}`))
    const sinHoras = ambito.locator('.pc-alerta--aviso').filter({ hasText: /Hoy ya no hay|Ese día no atendemos|Prueba con otro día|prueba con otro/i })
    await expect(conHoras.or(sinHoras)).toBeVisible()
    if (await conHoras.isVisible() && await libres.count() >= minimo) return libres
  }
  throw new Error(`Ningún día de la tira ofrece ${minimo} hora(s) libre(s)`)
}
