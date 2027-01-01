import { expect, test, type Locator, type Page } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, conCondiciones, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// B1 · La visita del profesional en el celular: la barra fija lleva solo la acción que toca y no tapa la visita.

test.use({ viewport: { width: 360, height: 740 } })

const ALTO_MAXIMO_BARRA = 96
const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

const creadas: number[] = []
test.afterEach(async () => {
  for (const id of creadas.splice(0)) await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1 AND estado <> 'Realizada'`, [id])
})

/**
 * Visita de Carlos con condiciones médicas registradas. El caso no depende de la hora en que corra la suite: `hora` es fija
 * y `abrir` pone el reloj del navegador a las 12:00 de hoy, así que la de las 23:50 todavía no ha empezado y la de las 00:02
 * empezó hace horas (ya admite «No atendida»).
 */
async function visita(o: { fecha?: string; hora: string; estado?: 'Programada' | 'Realizada' }) {
  const mascota = nombreMascota()
  const p = propietarioNuevo('barra')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  await conCondiciones(idMascota, 'Alérgico a la penicilina; soplo cardíaco leve')
  const id = await citaConfirmadaEn(idMascota, p.direccion, { fecha: o.fecha ?? hoyBogota(), hora: o.hora })
  if (o.estado) await sql('UPDATE cita SET estado = $2 WHERE id_cita = $1', [id, o.estado])
  creadas.push(id)
  return { id, mascota, propietario: p }
}

async function abrir(page: Page, id: number) {
  // Las ventanas de la visita las compara la web con su reloj. Mediodía queda a 12 h como mucho de la hora real: la sesión
  // (1 día) sigue vigente.
  await page.clock.setFixedTime(new Date(`${hoyBogota()}T12:00:00-05:00`))
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await page.goto(`/personal/citas/${id}`)
  const barra = page.getByRole('complementary', { name: 'Atención' })
  await expect(barra).toBeVisible()
  return barra
}

/** La barra mide como mucho 96 px, queda sobre el menú y no repite las condiciones ni muestra botones desactivados. */
async function barraCompacta(page: Page, barra: Locator) {
  const caja = (await barra.boundingBox())!
  const menu = (await page.getByRole('navigation', { name: 'Principal' }).boundingBox())!
  expect(caja.height, 'alto de la barra, sin el menú').toBeLessThanOrEqual(ALTO_MAXIMO_BARRA)
  expect(Math.round(caja.y + caja.height), 'la barra no se mete bajo el menú').toBeLessThanOrEqual(Math.round(menu.y) + 1)
  await expect(barra.getByRole('note'), 'las condiciones ya están arriba').toHaveCount(0)
  await expect(barra.locator('button:disabled'), 'sin botones desactivados en la barra').toHaveCount(0)
}

/** La barra ofrece exactamente estos botones, todos de 44 px o más. */
async function soloBotones(barra: Locator, nombres: RegExp[]) {
  const botones = barra.getByRole('button')
  await expect(botones).toHaveCount(nombres.length)
  for (const [i, nombre] of nombres.entries()) await expect(botones.nth(i)).toHaveAccessibleName(nombre)
  await tactiles(barra)
}

/** Zonas táctiles de 44 × 44 px como mínimo. */
async function tactiles(ambito: Locator) {
  // Un diálogo que aún se está abriendo se ve a escala 0,98 y sus 44 px miden 43: se mide cuando termina de aparecer.
  await ambito.page().evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    .map((a) => a.finished.catch(() => null))))
  for (const control of await ambito.locator('button:visible, a[href]:visible').all()) {
    const caja = (await control.boundingBox())!
    const nombre = (await control.getAttribute('aria-label')) ?? (await control.innerText())
    expect(Math.round(caja.height), `alto de «${nombre}»`).toBeGreaterThanOrEqual(44)
    expect(Math.round(caja.width), `ancho de «${nombre}»`).toBeGreaterThanOrEqual(44)
  }
}

async function masOpciones(page: Page, barra: Locator) {
  await barra.getByRole('button', { name: 'Más opciones' }).click()
  const opciones = page.getByRole('dialog', { name: 'Más opciones' })
  await expect(opciones).toBeVisible()
  return opciones
}

test('B1 · antes de la hora, la barra ofrece solo «Voy en camino» y la hora, la dirección y el contacto se ven sin desplazarse', async ({ page }) => {
  const v = await visita({ hora: '23:50' })
  const barra = await abrir(page, v.id)

  await test.step('la visita se lee sin desplazarse', async () => {
    const hora = page.locator('dd').filter({ hasText: /11:50/ })
    const direccion = page.getByTestId('lugar-visita')
    const comoLlegar = page.getByRole('link', { name: /^Cómo llegar/ })
    const llamar = page.getByRole('link', { name: /^Llamar a/ })
    await expect(llamar).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    const tope = (await barra.boundingBox())!.y
    for (const [nombre, dato] of Object.entries({ hora, direccion, comoLlegar, llamar })) {
      const caja = (await dato.boundingBox())!
      expect(caja.y, `${nombre} no queda por encima de la pantalla`).toBeGreaterThanOrEqual(0)
      expect(Math.round(caja.y + caja.height), `${nombre} no queda bajo la barra`).toBeLessThanOrEqual(Math.round(tope))
    }
  })

  await test.step('solo la acción que toca, en 96 px', async () => {
    await barraCompacta(page, barra)
    await soloBotones(barra, [/^Voy en camino/, /^Más opciones$/])
  })

  await test.step('las demás acciones están en «Más opciones», con su motivo', async () => {
    const opciones = await masOpciones(page, barra)
    await expect(opciones.getByRole('button', { name: 'Marcar realizada' })).toBeDisabled()
    await expect(opciones).toContainText(/Podrás marcarla como realizada desde las 11:50\s+p\.\s+m\./)
    await expect(opciones.getByRole('button', { name: 'No atendida' })).toBeDisabled()
    await expect(opciones).toContainText(/No atendida: disponible desde /)
    await tactiles(opciones)
    await page.keyboard.press('Escape')
    await expect(opciones).toHaveCount(0)
  })

  await test.step('avisar que va en camino: la barra lo dice y deja actualizar la hora en «Más opciones»', async () => {
    await barra.getByRole('button', { name: /^Voy en camino/ }).click()
    const aviso = page.getByRole('dialog', { name: /camino/i })
    await aviso.getByRole('radio', { name: /20 min/ }).check()
    await aviso.getByRole('button', { name: 'Enviar aviso' }).click()
    await expect(aviso).toHaveCount(0)
    await expect(barra.getByRole('status').filter({ hasText: /En camino, llegas hacia las/ })).toBeVisible()
    await barraCompacta(page, barra)
    await soloBotones(barra, [/^Más opciones$/])
    const opciones = await masOpciones(page, barra)
    await expect(opciones.getByRole('button', { name: /^Actualizar hora/ })).toBeVisible()
  })
})

test('B1 · con la hora cumplida la barra ofrece solo «Marcar realizada»; teclado y foco vuelven a su sitio', async ({ page }) => {
  const v = await visita({ hora: '00:02' })
  const barra = await abrir(page, v.id)
  await barraCompacta(page, barra)
  await soloBotones(barra, [/^Marcar realizada$/, /^Más opciones$/])

  const principal = barra.getByRole('button', { name: 'Marcar realizada' })
  const mas = barra.getByRole('button', { name: 'Más opciones' })
  await principal.focus()
  await page.keyboard.press('Tab')
  await expect(mas).toBeFocused()
  const aro = await mas.evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' || s.boxShadow !== 'none' })
  expect(aro, 'el foco se ve').toBe(true)

  await page.keyboard.press('Enter')
  const opciones = page.getByRole('dialog', { name: 'Más opciones' })
  await expect(opciones).toBeVisible()
  expect(await opciones.evaluate((el) => el.contains(document.activeElement)), 'el foco entra al diálogo').toBe(true)
  await expect(opciones.getByRole('button', { name: /^Voy en camino/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(opciones).toHaveCount(0)
  await expect(mas).toBeFocused()

  // Desde «Más opciones» se abre «No atendida»: un solo diálogo a la vez y, al cerrarlo, el foco vuelve a la barra.
  await page.keyboard.press('Enter')
  await opciones.getByRole('button', { name: 'No atendida' }).focus()
  await page.keyboard.press('Enter')
  const ausente = page.getByRole('dialog', { name: '¿Marcar como no atendida?' })
  await expect(ausente).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(ausente).toHaveCount(0)
  await expect(mas).toBeFocused()
})

test('B1 · por confirmar: solo «Confirmar visita», sin «Más opciones»', async ({ page }) => {
  const v = await visita({ hora: '23:50', estado: 'Programada' })
  const barra = await abrir(page, v.id)
  await barraCompacta(page, barra)
  await soloBotones(barra, [/^Confirmar visita$/])
})

test('B1 · realizada sin registro: solo «Registrar tratamiento»', async ({ page }) => {
  const v = await visita({ hora: '00:02', estado: 'Realizada' })
  const barra = await abrir(page, v.id)
  await barraCompacta(page, barra)
  await soloBotones(barra, [/^Registrar tratamiento$/])
})

test('B1 · sin acción disponible (otro día): una línea de texto y «Más opciones»', async ({ page }) => {
  const v = await visita({ fecha: masDias(hoyBogota(), 5), hora: '09:00' })
  const barra = await abrir(page, v.id)
  await expect(barra).toContainText(/Podrás marcarla como realizada desde el .+, la hora de inicio\./)
  await barraCompacta(page, barra)
  await soloBotones(barra, [/^Más opciones$/])
  const opciones = await masOpciones(page, barra)
  await expect(opciones.getByRole('button', { name: 'No atendida' })).toBeDisabled()
  await expect(opciones).toContainText(/No atendida: disponible desde el /)
  await expect(opciones.getByRole('button', { name: /^Voy en camino/ })).toHaveCount(0)
})
