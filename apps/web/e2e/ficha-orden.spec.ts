import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { API_URL, WEB_URL } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// B9 · Ficha de la mascota: primero las vacunas y la próxima visita; «Dar de baja» al final de todo.

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })

const SECCIONES = ['Próxima vacuna o control', 'Próximas visitas', 'Qué toma ahora', 'Alergias y enfermedades']

/** Cliente con una mascota que ya tiene refuerzo programado, dos medicamentos y una visita pagada. */
async function conFichaLlena(page: Page) {
  const p = propietarioNuevo('orden')
  const { token } = await clienteActivo(p)
  const nombre = nombreMascota()
  const id = await registrarMascota(token, nombre)
  const informar = async (tipo: string, datos: object) => {
    const r = await fetch(`${API_URL}/mascotas/${id}/${tipo}`, {
      method: 'POST', body: JSON.stringify(datos),
      headers: { 'Content-Type': 'application/json', Origin: WEB_URL, Authorization: `Bearer ${token}` },
    })
    expect(r.ok, `${tipo}: ${r.status}`).toBe(true)
  }
  await informar('vacunas', { nombre: 'Vacuna antirrábica', fecha: `${new Date().getFullYear() - 1}-03`, fecha_precision: 'mes', proximo_refuerzo: diaFuturo(60) })
  await informar('medicamentos', { nombre: 'Prednisolona', dosis: 'media tableta', frecuencia: 'en la mañana' })
  await informar('medicamentos', { nombre: 'Omeprazol', dosis: 'una cápsula', frecuencia: 'en ayunas' })
  await pagarCita(token, { id_mascota: id, id_servicio: 1, id_personal: 1, fecha: diaFuturo(12), hora_inicio: '11:00' })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto(`/cliente/mascotas/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Próxima vacuna o control' })).toContainText('Vacuna antirrábica')
  return { id, nombre }
}

const opciones = (page: Page) => page.locator('details').filter({ has: page.locator('summary', { hasText: 'Más opciones' }) })

test('B9 · las vacunas y la próxima visita van primero y se ven sin desplazarse en el celular', async ({ page }) => {
  await conFichaLlena(page)
  const titulos = await page.getByRole('tabpanel').getByRole('heading', { level: 2 }).allTextContents()
  expect(titulos.map((t) => t.trim()).filter((t) => SECCIONES.includes(t))).toEqual(SECCIONES)

  // 740 px de alto menos la barra de pestañas de abajo.
  for (const nombre of SECCIONES.slice(0, 2)) {
    const caja = (await page.getByRole('heading', { level: 2, name: nombre }).boundingBox())!
    expect(caja.y + caja.height, nombre).toBeLessThanOrEqual(740 - 64)
  }
})

test('B9 · «Dar de baja» queda al final de la ficha, en el celular y en el escritorio', async ({ page }) => {
  const { nombre } = await conFichaLlena(page)
  await expect(page.getByRole('button', { name: `Dar de baja a ${nombre}` })).toBeHidden()

  // En el DOM: es lo último del panel y no vive dentro de la rejilla de la información.
  const enElDom = await opciones(page).evaluate((d) => {
    const panel = d.closest('[role="tabpanel"]')!
    const despues = [...panel.querySelectorAll('section, h2, a, button')]
      .filter((el) => !d.contains(el) && !!(d.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))
    return { enRejilla: !!d.closest('.pc-mascota-cuerpo'), despues: despues.length }
  })
  expect(enElDom).toEqual({ enRejilla: false, despues: 0 })

  // A la vista: ninguna sección (incluidas Peso y Ficha) termina por debajo de él.
  for (const [width, height] of [[360, 740], [1280, 800]]) {
    await page.setViewportSize({ width, height })
    const arriba = (await opciones(page).boundingBox())!.y
    for (const seccion of [...SECCIONES, 'Peso', 'Ficha']) {
      const caja = (await page.getByRole('tabpanel').getByRole('region', { name: seccion, exact: true }).boundingBox())!
      expect(arriba, `${seccion} a ${width} px`).toBeGreaterThanOrEqual(Math.floor(caja.y + caja.height))
    }
  }
})

test('B9 · con teclado se llega al final, se abre «Más opciones» y el foco vuelve al botón', async ({ page }) => {
  const { nombre } = await conFichaLlena(page)
  const resumen = opciones(page).locator('summary')
  // Es el último control de la página.
  const ultimo = await page.getByRole('main').evaluate((main) => {
    const controles = [...main.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, summary, [tabindex="0"]')]
      .filter((el) => el.checkVisibility())
    return controles.at(-1)?.textContent?.trim()
  })
  expect(ultimo).toBe('Más opciones')

  await resumen.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  const boton = page.getByRole('button', { name: `Dar de baja a ${nombre}` })
  await expect(boton).toBeFocused()
  expect(await boton.evaluate((b) => getComputedStyle(b).outlineStyle)).not.toBe('none')
  await page.keyboard.press('Enter')
  const dialogo = page.getByRole('dialog', { name: `¿Dar de baja a ${nombre}?` })
  await expect(dialogo).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialogo).toBeHidden()
  await expect(boton).toBeFocused()
})

test('B9 · en 360 px no hay desborde y todo lo que se toca mide 44 px', async ({ page }) => {
  await conFichaLlena(page)
  for (const pestana of ['Resumen', 'Vacunas', 'Medicamentos', 'Historial']) {
    await page.getByRole('tab', { name: pestana }).click()
    await expect(page.getByRole('tab', { name: pestana })).toHaveAttribute('aria-selected', 'true')
    if (pestana === 'Resumen') await opciones(page).locator('summary').click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), pestana).toBeLessThanOrEqual(0)
    const pequenos = await page.getByRole('main').evaluate((main) =>
      [...main.querySelectorAll<HTMLElement>('a[href], button, input, select, summary')]
        .filter((el) => el.checkVisibility() && !el.closest('p, .pc-sr') && el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.textContent?.trim()} (${Math.round(el.getBoundingClientRect().height)} px)`))
    expect(pequenos, pestana).toEqual([])
  }
})
