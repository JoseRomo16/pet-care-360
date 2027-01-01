import { expect, test, type Page } from '@playwright/test'
import { elegirDia } from './support/calendario'
import { clienteActivo, registrarMascota } from './support/api'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// Orden y paso del tiempo en el asistente de «Programar cita». Ninguna prueba llega a agendar.

async function entrar(page: Page, etiqueta: string, cuantas = 1) {
  const p = propietarioNuevo(etiqueta)
  const mascotas = Array.from({ length: cuantas }, () => nombreMascota())
  const { token } = await clienteActivo(p)
  for (const m of mascotas) await registrarMascota(token, m)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  return mascotas
}

const paso2 = (page: Page) => page.getByRole('region', { name: 'Elige el día y la hora' })
const confirma = (page: Page) => page.getByRole('heading', { name: 'Confirma los detalles' })

test('elegir la hora antes que la mascota lleva el foco a lo que falta: la mascota', async ({ page }) => {
  const [primera] = await entrar(page, 'sinmascota', 2)
  await page.goto('/cliente/agendar')
  // Con varias mascotas ninguna viene marcada: el servicio se puede tocar primero.
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  const horas = await elegirDia(page, { desde: 3 })
  const hora = (await horas.first().getAttribute('aria-label'))!
  await horas.first().click()

  await expect(page.getByRole('heading', { name: '¿Para quién es la cita?' })).toBeFocused()
  await expect(page.getByRole('heading', { name: '¿Para quién es la cita?' })).toBeInViewport()

  await test.step('al elegirla se sigue con la hora ya tomada', async () => {
    await page.getByRole('button', { name: new RegExp(`^${primera}`) }).click()
    await expect(confirma(page)).toBeFocused()
    await expect(paso2(page)).toContainText(hora, { useInnerText: true })
  })
})

test('elegida la hora, el día no cambia solo aunque pase el tiempo', async ({ page }) => {
  const [mascota] = await entrar(page, 'reloj')
  // Fecha, horas y festivos fijos: la prueba trata del reloj del navegador, no del día en que corre.
  await page.route('**/api/v1/configuracion', (ruta) => ruta.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { ciudades: ['Pasto'], cita_antelacion_min: 120, cita_traslado_min: 30, festivos: [] },
  }))
  await page.route('**/citas/disponibilidad?**', async (ruta) => {
    const fecha = new URL(ruta.request().url()).searchParams.get('fecha')!
    await ruta.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { fecha, id_servicio: 1, duracion_min: 40, horarios: [{ hora_inicio: '17:00', hora_fin: '17:40', disponible: true, id_personal: 1, personal: 'Carlos' }] },
    })
  })
  // Consulta de 40 min con 2 h de anticipación: hasta las 3:00 p. m. todavía cabe hoy (último inicio 5:00 p. m.).
  // Es un miércoles pasado: la web cierra la sesión si su reloj va más allá del vencimiento del token.
  await page.clock.install({ time: new Date('2026-08-05T14:55:00-05:00') })
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  await expect(page.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"]')).toHaveAccessibleName(/, hoy$/)
  // No se toca ningún día: solo la hora.
  await page.getByRole('group', { name: 'Hora de inicio' }).getByRole('button').first().click()
  await expect(confirma(page)).toBeVisible()
  const resumen = page.getByRole('complementary', { name: 'Tu cita' })
  await expect(resumen).toContainText(/Hoy, 5:00/)

  await page.clock.fastForward('10:00') // 3:05 p. m.: para una reserva nueva ya se propondría mañana
  await page.waitForTimeout(500)
  await expect(resumen).toContainText(/Hoy, 5:00/)
  await expect(paso2(page)).toContainText(/Hoy, 5:00/, { useInnerText: true })
})

test('en escritorio, al reabrir el paso de la hora hay una salida visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const [mascota] = await entrar(page, 'listo')
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  const horas = await elegirDia(page, { desde: 3 })
  const hora = (await horas.first().getAttribute('aria-label'))!
  await horas.first().click()
  await paso2(page).getByRole('button', { name: /^Cambiar/ }).click()

  const listo = paso2(page).getByRole('button', { name: 'Listo' })
  await expect(listo).toBeVisible()
  await listo.click()
  await expect(confirma(page)).toBeFocused()
  await expect(paso2(page)).toContainText(hora, { useInnerText: true })
})
