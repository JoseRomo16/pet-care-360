import { expect, test, type Locator, type Page } from '@playwright/test'
import { nombreFestivo } from '../../api/src/utils/festivos.js'
import { elegirDia } from './support/calendario'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { API_URL } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// B6 y B8 de la auditoría: reservar y reprogramar desde un celular. Ninguna prueba agenda ni cambia reglas de cobro:
// solo recorren la elección de servicio, día y hora (la de reprogramar mueve su propia cita).
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } })

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const sumarDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

async function clienteConMascota(page: Page, etiqueta: string) {
  const p = propietarioNuevo(etiqueta)
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  return { token, mascota, idMascota }
}

async function elegirServicio(page: Page, mascota: string, servicio = 'Consulta general') {
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
}

/** Zona táctil mínima de 44 × 44 px. */
async function esTactil(control: Locator) {
  const caja = (await control.boundingBox())!
  expect(Math.round(caja.width), 'ancho de la zona táctil').toBeGreaterThanOrEqual(44)
  expect(Math.round(caja.height), 'alto de la zona táctil').toBeGreaterThanOrEqual(44)
}

/** El control enfocado no queda debajo de nada (barra fija, pie del diálogo, menú). */
const sinTapar = (control: Locator) => control.evaluate((el) => {
  const r = el.getBoundingClientRect()
  return [r.top + 3, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)))
})

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

test('cada paso terminado queda en una fila con «Cambiar» y el foco pasa al siguiente', async ({ page }) => {
  const { mascota } = await clienteConMascota(page, 'pasos')
  await page.goto('/cliente/agendar')
  await elegirServicio(page, mascota)

  const paso1 = page.getByRole('region', { name: 'Mascota y servicio' })
  const paso2 = page.getByRole('region', { name: 'Elige el día y la hora' })
  const cambiar1 = paso1.getByRole('button', { name: /^Cambiar/ })
  const cambiar2 = paso2.getByRole('button', { name: /^Cambiar/ })

  await test.step('mascota y servicio se resumen y el foco queda en «Elige el día y la hora»', async () => {
    await expect(page.getByRole('heading', { name: 'Elige el día y la hora' })).toBeFocused()
    await expect(cambiar1).toBeVisible()
    await expect(page.getByRole('group', { name: '¿Qué servicio necesitas?' })).toBeHidden()
    await expect(page.getByRole('group', { name: '¿Para quién es la cita?' })).toBeHidden()
    await expect(paso1).toContainText(mascota, { useInnerText: true })
    await expect(paso1).toContainText('Consulta general', { useInnerText: true })
    await esTactil(cambiar1)
  })

  const horas = await elegirDia(page, { desde: 3 })
  const hora = (await horas.first().getAttribute('aria-label'))!
  await horas.first().click()

  await test.step('día y hora se resumen y el foco queda en «Confirma los detalles»', async () => {
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeFocused()
    await expect(cambiar2).toBeVisible()
    await expect(page.getByRole('group', { name: 'Día de la cita' })).toBeHidden()
    await expect(page.getByRole('group', { name: 'Hora de inicio' })).toBeHidden()
    await expect(paso2).toContainText(hora, { useInnerText: true })
    await esTactil(cambiar2)
  })

  await test.step('con el teclado, «Cambiar» reabre el paso, deja el foco en su título y conserva lo elegido', async () => {
    await cambiar2.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Elige el día y la hora' })).toBeFocused()
    const grupo = page.getByRole('group', { name: 'Hora de inicio' })
    await expect(grupo.getByRole('button', { name: hora, exact: true })).toHaveAttribute('aria-pressed', 'true')
    // Tocar la misma hora basta para volver a cerrar el paso.
    await grupo.getByRole('button', { name: hora, exact: true }).click()
    await expect(page.getByRole('group', { name: 'Hora de inicio' })).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeFocused()
  })

  await test.step('cambiar el servicio pide otra hora', async () => {
    await cambiar1.click()
    await expect(page.getByRole('heading', { name: 'Mascota y servicio' })).toBeFocused()
    await page.getByRole('button', { name: /^Baño y peluquería/ }).click()
    await expect(paso1).toContainText('Baño y peluquería', { useInnerText: true })
    await expect(page.getByRole('group', { name: '¿Qué servicio necesitas?' })).toBeHidden()
    await expect(page.getByRole('group', { name: 'Día de la cita' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toHaveCount(0)
  })
  await sinDesborde(page)
})

test('las horas se agrupan en Mañana y Tarde, con zonas táctiles de 44 px', async ({ page }) => {
  const { mascota } = await clienteConMascota(page, 'franjas')
  await page.goto('/cliente/agendar')
  await elegirServicio(page, mascota)
  await elegirDia(page, { desde: 3 })

  const horas = page.getByRole('group', { name: 'Hora de inicio' })
  for (const [franja, sufijo] of [['Mañana', /a\.\sm\./], ['Tarde', /p\.\sm\./]] as const) {
    const botones = horas.getByRole('group', { name: franja }).getByRole('button')
    await expect(botones.first()).toBeVisible()
    const etiquetas = await botones.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''))
    for (const e of etiquetas) expect(e).toMatch(sufijo)
    await esTactil(botones.first())
  }
  await esTactil(page.getByRole('group', { name: 'Día de la cita' }).getByRole('button').first())
  await sinDesborde(page)
})

test('elegir otro día no hace saltar la página', async ({ page }) => {
  const { mascota } = await clienteConMascota(page, 'sinsalto')
  await page.goto('/cliente/agendar')
  await elegirServicio(page, mascota)
  await elegirDia(page, { desde: 3 })

  // La respuesta tarda un poco, como en la calle: mientras tanto las horas no deben desaparecer y encoger la página.
  await page.route('**/citas/disponibilidad?**', async (ruta) => {
    await new Promise((r) => setTimeout(r, 700))
    await ruta.continue()
  })
  const tira = page.getByRole('group', { name: 'Día de la cita' })
  const dias = tira.getByRole('button')
  const elegido = await dias.evaluateAll((bs) => bs.findIndex((b) => b.getAttribute('aria-pressed') === 'true'))
  const otro = [2, 3, 4, 5, 6, 7, 8].find((i) => i !== elegido && !nombreFestivo(sumarDias(hoyBogota(), i)))!
  const nombre = (await dias.nth(otro).getAttribute('aria-label'))!
  const etiqueta = nombre.slice(nombre.indexOf(', ') + 2)

  // Con la tira arriba, si las horas desaparecieran la página se acortaría y el navegador la bajaría.
  await tira.evaluate((t) => t.scrollIntoView({ block: 'start', behavior: 'instant' }))
  const antes = (await tira.boundingBox())!.y
  await dias.nth(otro).click()
  await expect(page.getByText(new RegExp(`horarios? libres? para ${etiqueta}`))).toBeVisible()
  expect(Math.abs((await tira.boundingBox())!.y - antes), 'la tira de días no se mueve').toBeLessThanOrEqual(2)
})

test('los festivos se ven marcados en la tira antes de tocarlos', async ({ page }) => {
  await test.step('la API publica los festivos con la misma regla con la que rechaza agendar', async () => {
    const { festivos } = await (await fetch(`${API_URL}/configuracion`)).json() as { festivos?: { fecha: string; nombre: string }[] }
    expect(festivos, 'GET /configuracion entrega festivos').toBeTruthy()
    for (const f of festivos!) expect(f.nombre).toBe(nombreFestivo(f.fecha))
    const siguiente = Number(hoyBogota().slice(0, 4)) + 1
    expect(festivos!.map((f) => f.fecha)).toContain(`${siguiente}-01-01`)
  })

  const { mascota } = await clienteConMascota(page, 'festivo')
  // La tira muestra 14 días y puede no caer ningún festivo real: se fija uno a 3 días para comprobar cómo se pinta.
  await page.route('**/api/v1/configuracion', async (ruta) => {
    const respuesta = await ruta.fetch()
    const json = await respuesta.json()
    json.festivos = [{ fecha: sumarDias(hoyBogota(), 3), nombre: 'Día de prueba' }]
    await ruta.fulfill({ response: respuesta, json })
  })
  await page.goto('/cliente/agendar')
  await elegirServicio(page, mascota)

  const dias = page.getByRole('group', { name: 'Día de la cita' }).getByRole('button')
  await expect(dias.nth(3)).toContainText('Festivo')
  await expect(dias.nth(3)).toHaveAccessibleDescription(/Festivo: Día de prueba/)
  await expect(dias.nth(3)).toHaveAttribute('aria-pressed', 'false')
  await expect(dias.nth(4)).not.toContainText('Festivo')
  await expect(dias.nth(4)).toHaveAccessibleDescription('')
})

test('barra inferior: servicio, fecha, valor y continuar, siempre a la vista y sin tapar los campos', async ({ page }) => {
  const { mascota } = await clienteConMascota(page, 'barra')
  await page.goto('/cliente/agendar')
  await elegirServicio(page, mascota)
  const barra = page.getByTestId('barra-reserva')

  await test.step('antes de elegir la hora: resumen y «Continuar» todavía apagado', async () => {
    await expect(barra).toBeInViewport({ ratio: 1 })
    await expect(barra).toContainText('Consulta general')
    await expect(barra).toContainText(/60\.000/)
    await expect(barra.getByRole('button', { name: /^Continuar/ })).toBeDisabled()
  })

  const horas = await elegirDia(page, { desde: 3 })
  const dia = (await page.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"] strong').textContent())!
  const hora = (await horas.first().getAttribute('aria-label'))!
  await horas.first().click()

  await test.step('con todo elegido: fecha, hora, valor y el botón, arriba y abajo de la página', async () => {
    const continuar = barra.getByRole('button', { name: /^Continuar al pago/ })
    for (const destino of ['arriba', 'abajo']) {
      await page.evaluate((d) => window.scrollTo(0, d === 'arriba' ? 0 : document.documentElement.scrollHeight), destino)
      await expect(barra, destino).toBeInViewport({ ratio: 1 })
      await expect(continuar, destino).toBeInViewport({ ratio: 1 })
    }
    await expect(barra).toContainText('Consulta general')
    await expect(barra).toContainText(new RegExp(`\\b${dia}\\b`))
    await expect(barra).toContainText(hora)
    await expect(barra).toContainText(/60\.000/)
    await expect(continuar).toBeEnabled()
    await esTactil(continuar)
    expect((await barra.boundingBox())!.height, 'la barra no se come la pantalla').toBeLessThanOrEqual(140)
  })

  await test.step('al avanzar con el teclado, la barra no tapa el campo enfocado', async () => {
    await page.getByLabel('Dirección de la visita').focus()
    await page.keyboard.press('Tab')
    const indicaciones = page.getByLabel(/Indicaciones para el profesional/)
    await expect(indicaciones).toBeFocused()
    expect(await sinTapar(indicaciones)).toBe(true)
  })
  await sinDesborde(page)
})

test('reprogramar: «Confirmar nuevo horario» siempre está a la vista en 360 × 740', async ({ page }) => {
  const { token, idMascota } = await clienteConMascota(page, 'repcel')
  const { idCita } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(9), hora_inicio: '10:00' })
  await page.goto(`/cliente/citas/${idCita}`)
  await page.getByRole('button', { name: 'Reprogramar' }).click()

  const dialogo = page.getByRole('dialog', { name: 'Reprogramar cita' })
  const confirmar = dialogo.getByRole('button', { name: 'Confirmar nuevo horario' })

  await test.step('nada más abrir, sin desplazarse', async () => {
    await expect(dialogo.getByRole('group', { name: 'Hora de inicio' })).toBeVisible()
    await expect(confirmar).toBeInViewport({ ratio: 1 })
    await esTactil(confirmar)
    await esTactil(dialogo.getByRole('button', { name: 'Conservar horario' }))
  })

  const horas = await elegirDia(dialogo, { desde: 3, excluirActual: true })
  const ultima = horas.last()
  const hora = (await ultima.getAttribute('aria-label'))!

  await test.step('al llegar a la última hora con el teclado, ni ella ni el botón quedan tapados', async () => {
    await ultima.focus()
    await expect(ultima).toBeInViewport({ ratio: 1 })
    expect(await sinTapar(ultima)).toBe(true)
    await page.keyboard.press('Enter')
    await expect(ultima).toHaveAttribute('aria-pressed', 'true')
    await expect(confirmar).toBeEnabled()
    await expect(confirmar).toBeInViewport({ ratio: 1 })
    await expect(dialogo.getByText(/^Nuevo horario:/)).toBeInViewport({ ratio: 1 })
    await expect(dialogo.getByText(/^Nuevo horario:/)).toContainText(hora)
  })

  await test.step('se confirma desde ahí', async () => {
    await sinDesborde(page)
    await confirmar.click()
    await expect(page.getByText('Cita reprogramada')).toBeVisible()
    await expect(dialogo).toBeHidden()
  })
})
