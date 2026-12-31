import { expect, test } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// A4: el largo de cada barra del Panel es su parte del total, el mismo número que dice el porcentaje.
test('panel: las barras miden lo mismo que su porcentaje', async ({ page }) => {
  const { token } = await clienteActivo(propietarioNuevo('barras'))
  const idMascota = await registrarMascota(token, nombreMascota())
  await citaConfirmadaEn(idMascota, 'Calle 1', { minutos: 3 * 24 * 60 })
  const otra = await citaConfirmadaEn(idMascota, 'Calle 2', { minutos: 4 * 24 * 60 })
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [otra]) // así hay al menos dos estados

  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  for (const nombre of ['Citas por estado', 'Servicios más pedidos']) {
    const filas = page.getByRole('list', { name: nombre }).getByRole('listitem')
    await expect(filas.first()).toBeVisible()
    for (const fila of await filas.all()) {
      const pct = parseInt((await fila.locator('.pc-reparto__pct').textContent())!, 10)
      const largo = Number(await fila.locator('rect').getAttribute('width'))
      expect(Math.abs(largo - pct), `${nombre}: barra ${largo} frente a ${pct} %`).toBeLessThanOrEqual(0.5)
    }
  }
})

// A4: con más de seis servicios, el porcentaje sigue siendo sobre todas las citas y no sobre los seis que se muestran.
test('panel: «Servicios más pedidos» calcula sobre el total de citas', async ({ page }) => {
  const { token } = await clienteActivo(propietarioNuevo('siete'))
  await citaConfirmadaEn(await registrarMascota(token, nombreMascota()), 'Calle 1', { minutos: 5 * 24 * 60 })
  // Siete servicios distintos sin tocar el catálogo: se reescribe el nombre en la respuesta de la API.
  let total = 0
  await page.route(/\/api\/v1\/citas(\?.*)?$/, async (ruta) => {
    const respuesta = await ruta.fetch()
    const citas = await respuesta.json() as object[]
    const siete = Array.from({ length: Math.max(10, citas.length) }, (_, i) => ({ ...citas[i % citas.length], id_cita: i + 1, servicio: i < 4 ? 'Servicio A' : `Servicio ${'BCDEFG'[i % 6]}` }))
    total = siete.length
    await ruta.fulfill({ response: respuesta, json: siete })
  })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  const filas = page.getByRole('list', { name: 'Servicios más pedidos' }).getByRole('listitem')
  await expect(filas).toHaveCount(6)
  for (const fila of await filas.all()) {
    // La cantidad y el porcentaje van pegados en el texto («415 %» es 4 y 15 %): se separan por su elemento.
    const texto = (await fila.locator('.pc-reparto__n').textContent())!
    const pct = (await fila.locator('.pc-reparto__pct').textContent())!
    const n = Number(texto.slice(0, -pct.length))
    expect(parseInt(pct, 10), await fila.textContent() ?? '').toBe(Math.round((n / total) * 100))
  }
})
