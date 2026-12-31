import { expect, test } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// Estilos que se comprueban con la página ya pintada: visibilidad, contraste y posición.

test('A3 · en la tabla de Citas el estado se ve una sola vez por fila, a cualquier ancho', async ({ page }) => {
  const nombre = nombreMascota()
  const { token } = await clienteActivo(propietarioNuevo('chip'))
  const id = await citaConfirmadaEn(await registrarMascota(token, nombre), 'Calle 1', { minutos: 0 })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  for (const ruta of ['/admin', '/admin/citas']) {
    await page.goto(ruta)
    const fila = page.getByRole('row').filter({ hasText: nombre })
    for (const width of [1280, 1920, 1024, 800, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(fila).toHaveCount(1)
      await expect(fila.getByText('Confirmada', { exact: true }).filter({ visible: true }), `${ruta} a ${width} px`).toHaveCount(1)
    }
    // Sin la columna Estado, el chip va en su propia línea (en flex: el segundo aviso no se pega al primero).
    await expect(fila.locator('.pc-citas__chip')).toHaveCSS('display', 'flex')
  }
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})
