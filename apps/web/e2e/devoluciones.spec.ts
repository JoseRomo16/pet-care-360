import { expect, test } from '@playwright/test'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// La pasarela de las E2E es la simulada y no produce anulaciones de Wompi: las respuestas de devoluciones se simulan aquí.
// Las reglas del cierre (cuándo se permite) las prueba la API en apps/api/tests/devoluciones.test.js.
test('Devoluciones: una «Fallida» que Wompi no encuentra se cierra con confirmación expresa y nota', async ({ page }) => {
  const fila = {
    id_devolucion: 501, id_pago: 1, id_cita: null, monto: '60000', estado: 'Fallida', metodo: 'pasarela', motivo: 'Cancelada', nota: null,
    fecha_solicitud: new Date().toISOString(), fecha_proceso: null, referencia: 'PC-CIERRE-1', medio_pago: 'Tarjeta', proveedor: 'wompi',
    cliente: 'Ana Prueba', cliente_correo: 'ana@e2e.test', servicio: 'Consulta general', mascota: 'Rocky', fecha_cita: null, hora_cita: null,
  }
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  let enviado: unknown
  await page.route(/\/api\/v1\/devoluciones/, async (ruta) => {
    const pet = ruta.request()
    const url = pet.url()
    if (pet.method() === 'OPTIONS') return ruta.fulfill({ status: 204, headers: cors })
    if (url.endsWith('/resumen')) return ruta.fulfill({ headers: cors, json: { pendientes: 1, monto_pendiente: 60000, procesadas: 0 } })
    if (url.endsWith('/501/devuelta')) {
      return ruta.fulfill({ status: 422, headers: cors, json: { error: { code: 'TRANSACCION_NO_ENCONTRADA', message: 'Wompi no encuentra esta transacción.' } } })
    }
    if (url.endsWith('/501/cierre-verificado')) {
      enviado = pet.postDataJSON()
      return ruta.fulfill({ headers: cors, json: { ...fila, estado: 'Procesada', metodo: 'manual' } })
    }
    return ruta.fulfill({ headers: cors, json: [fila] })
  })

  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/admin/devoluciones')
  await page.getByRole('button', { name: 'Marcar como devuelta' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Marcar como devuelta' })
  await dialogo.getByLabel('Cómo se devolvió').fill('Transferencia')
  await dialogo.getByRole('button', { name: 'Marcar como devuelta' }).click()

  await expect(dialogo.getByText('Wompi no encuentra esta transacción.')).toBeVisible()
  const cerrar = dialogo.getByRole('button', { name: 'Cerrar con verificación' })
  await dialogo.getByLabel('Qué revisaste').fill('Revisado en el panel: transferido el 12/01')
  await expect(cerrar).toBeDisabled() // falta la confirmación expresa
  await dialogo.getByRole('checkbox', { name: /recibió su dinero una sola vez/ }).check()
  await cerrar.click()
  await expect(dialogo).toBeHidden()
  expect(enviado).toEqual({ confirmo: true, nota: 'Revisado en el panel: transferido el 12/01' })
})
