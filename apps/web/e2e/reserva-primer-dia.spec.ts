import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

/**
 * El primer día que se propone, la fecha ya elegida y el botón de confirmar en escritorio.
 *
 * No dependen del día en que corren: el reloj del navegador queda en fechas FIJAS y los festivos y los horarios se simulan.
 * Las fechas son pasadas a propósito: la web cierra la sesión si su reloj pasa del vencimiento del token.
 * Agosto de 2026: miércoles 5, jueves 6, viernes 7 (festivo, Batalla de Boyacá), sábado 8. Ninguna prueba llega a agendar.
 */
const FESTIVOS = [{ fecha: '2026-08-07', nombre: 'Batalla de Boyacá' }, { fecha: '2026-08-17', nombre: 'La Asunción de la Virgen' }]
const HORAS = ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00']
const cors = { 'access-control-allow-origin': '*' }
const bogota = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-05:00`)

async function simular(page: Page) {
  await page.route('**/api/v1/configuracion', (ruta) => ruta.fulfill({
    headers: cors, json: { ciudades: ['Pasto'], cita_antelacion_min: 120, cita_traslado_min: 30, festivos: FESTIVOS },
  }))
  await page.route('**/citas/disponibilidad?**', async (ruta) => {
    const fecha = new URL(ruta.request().url()).searchParams.get('fecha')!
    const festivo = FESTIVOS.find((f) => f.fecha === fecha)
    await ruta.fulfill({
      headers: cors,
      json: {
        fecha, id_servicio: 1, duracion_min: 40, motivo_sin_horarios: festivo ? `Festivo: ${festivo.nombre}` : null,
        horarios: festivo ? [] : HORAS.map((h) => ({ hora_inicio: h, hora_fin: h.replace(':00', ':40'), disponible: true, id_personal: 1, personal: 'Carlos' })),
      },
    })
  })
}

async function cliente(etiqueta: string) {
  const p = propietarioNuevo(etiqueta)
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  return { ...p, mascota }
}

async function entrarComoCliente(page: Page, c: { correo: string; contrasena: string }) {
  await iniciarSesion(page, c.correo, c.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
}

async function elegirEnAgendar(page: Page, mascota: string) {
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
}

/** «Nueva cita» hasta tener mascota y servicio. */
async function nuevaCita(page: Page, mascota: string) {
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/admin/citas/nueva')
  await page.getByLabel('Nombre de la mascota, del propietario o su correo').fill(mascota)
  await page.getByRole('button', { name: 'Buscar' }).click()
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
}

const diaElegido = (page: Page) => page.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"]')
const horas = (page: Page) => page.getByRole('group', { name: 'Hora de inicio' }).getByRole('button')

test.describe('un festivo no se propone como primer día', () => {
  const casos = [
    { nombre: 'mañana es festivo y hoy ya no cabe una visita', ahora: bogota('2026-08-06', '17:50') },
    { nombre: 'hoy es festivo', ahora: bogota('2026-08-07', '09:00') },
  ]
  for (const caso of casos) {
    test(`Agendar: ${caso.nombre}`, async ({ page }) => {
      const c = await cliente('festivo')
      await simular(page)
      await page.clock.setFixedTime(caso.ahora)
      await entrarComoCliente(page, c)
      await elegirEnAgendar(page, c.mascota)

      await expect(diaElegido(page)).toHaveAccessibleName(/ 8 ago, /)
      await expect(horas(page).first()).toBeVisible()
    })
  }

  test('portada: «Reserva tu visita» propone el siguiente día con atención', async ({ page }) => {
    await simular(page)
    await page.clock.setFixedTime(bogota('2026-08-06', '17:50'))
    await page.setViewportSize({ width: 390, height: 780 }) // el mismo ancho con el que publicas.spec abre «Reservar»
    await page.goto('/')
    await page.getByRole('button', { name: 'Reservar', exact: true }).first().click()
    await expect(page.getByLabel('Día', { exact: true })).toHaveValue('2026-08-08')
  })

  test('administrador: «Nueva cita» tampoco lo propone', async ({ page }) => {
    const c = await cliente('festivoadmin')
    await simular(page)
    await page.clock.setFixedTime(bogota('2026-08-07', '09:00'))
    await nuevaCita(page, c.mascota)

    await expect(diaElegido(page)).toHaveAccessibleName(/ 8 ago, /)
    await expect(horas(page).first()).toBeVisible()
  })
})

test('«Nueva cita»: elegida la hora, la fecha no cambia sola aunque pase el tiempo', async ({ page }) => {
  const c = await cliente('relojadmin')
  await simular(page)
  let enviada: string | undefined
  await page.route('**/api/v1/citas', async (ruta) => {
    if (ruta.request().method() !== 'POST') return ruta.fallback()
    enviada = ruta.request().postDataJSON().fecha
    await ruta.fulfill({ status: 409, headers: cors, json: { error: { code: 'CITA_SOLAPADA', message: 'Prueba: no se agenda.' } } })
  })
  // Consulta de 40 min: el último inicio es a las 5:00 p. m.; pasado ese momento, para una cita nueva ya se propondría mañana.
  await page.clock.install({ time: bogota('2026-08-05', '16:55') })
  await nuevaCita(page, c.mascota)
  await expect(diaElegido(page)).toHaveAccessibleName(/, hoy$/)
  await page.getByRole('button', { name: /^5:00/ }).click()
  const confirma = page.getByRole('region', { name: 'Confirma' })
  await expect(confirma).toContainText(/Hoy, 5:00/)

  await page.clock.fastForward('10:00') // 5:05 p. m.
  // Escribir vuelve a pintar la pantalla: la fecha no debe moverse.
  await page.getByLabel('Indicaciones para el profesional').fill('Timbre dañado')
  await expect(confirma).toContainText(/Hoy, 5:00/)
  await page.getByRole('button', { name: 'Programar cita' }).click()
  await expect.poll(() => enviada).toBe('2026-08-05')
})

test('a 1280 px, «Continuar al pago» se ve sin desplazarse al confirmar y no tapa lo que se escribe', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const c = await cliente('escritorio')
  await simular(page)
  await page.clock.setFixedTime(bogota('2026-08-05', '09:00'))
  await entrarComoCliente(page, c)
  await elegirEnAgendar(page, c.mascota)
  await page.getByRole('button', { name: /^3:00/ }).click()
  await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeFocused()

  const continuar = page.getByRole('button', { name: /^Continuar al pago/ })
  await expect(continuar).toBeInViewport({ ratio: 1 })

  await test.step('también con la página arriba del todo', async () => {
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(continuar).toBeInViewport({ ratio: 1 })
  })

  await test.step('al enfocar las indicaciones, la barra no las tapa', async () => {
    const indicaciones = page.getByLabel('Indicaciones para el profesional')
    await indicaciones.focus()
    const campo = (await indicaciones.boundingBox())!
    const barra = (await page.getByTestId('barra-reserva').boundingBox())!
    expect(campo.y + campo.height).toBeLessThanOrEqual(barra.y)
  })
})
