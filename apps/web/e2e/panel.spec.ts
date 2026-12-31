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
