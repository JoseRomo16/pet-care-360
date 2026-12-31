import { expect, test } from '@playwright/test'
import { agendarConPlan, clienteActivo, comprarPlan, diaFuturo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// La API rechaza reprogramar pasado el plazo (2 horas antes): la administración no debe ver el botón.
test('admin: pasado el plazo no se ofrece «Reprogramar» y se dice qué sí se puede hacer', async ({ page }) => {
  const { token } = await clienteActivo(propietarioNuevo('plazo'))
  const idMascota = await registrarMascota(token, nombreMascota())
  const aTiempo = await citaConfirmadaEn(idMascota, 'Calle 1', { minutos: 3 * 24 * 60 })
  const sinPlazo = await citaConfirmadaEn(idMascota, 'Calle 2', { minutos: 60 })
  const iniciada = await citaConfirmadaEn(idMascota, 'Calle 3', { minutos: -30 })

  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  const gestion = page.getByRole('complementary', { name: 'Gestión de la cita' })
  const reprogramar = gestion.getByRole('button', { name: 'Reprogramar' })

  await page.goto(`/admin/citas/${aTiempo}`)
  await expect(reprogramar).toBeVisible()
  await expect(gestion.getByText('El plazo para reprogramar ya pasó')).toHaveCount(0)

  await page.goto(`/admin/citas/${sinPlazo}`)
  await expect(gestion.getByText('El plazo para reprogramar ya pasó. Puedes cambiar de profesional o cancelar la cita.')).toBeVisible()
  await expect(reprogramar).toHaveCount(0)
  await expect(gestion.getByRole('button', { name: 'Cambiar profesional' })).toBeVisible()
  // Sin nadie libre tampoco se sugiere reprogramar, porque el plazo ya cerró.
  await page.route(/\/citas\/\d+\/profesionales$/, (ruta) => ruta.fulfill({ json: [] }))
  await gestion.getByRole('button', { name: 'Cambiar profesional' }).click()
  await expect(page.getByRole('dialog')).toContainText('No hay otro profesional libre a esa hora. Puedes cancelar la visita.')

  await page.goto(`/admin/citas/${iniciada}`)
  await expect(gestion.getByText('El plazo para reprogramar ya pasó. Puedes cancelar la cita.')).toBeVisible()
  await expect(reprogramar).toHaveCount(0)
  await expect(gestion.getByRole('button', { name: 'Cambiar profesional' })).toHaveCount(0)
})

test('admin: un plan pagado en el otro modo de pago explica por qué no se puede reprogramar', async ({ page }) => {
  const { token } = await clienteActivo(propietarioNuevo('otromodo'))
  const idMascota = await registrarMascota(token, nombreMascota())
  const suscripcion = await comprarPlan(token, idMascota, 1)
  const id = await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: suscripcion, id_servicio: 1, id_personal: 1, fecha: diaFuturo(12), hora_inicio: '10:00' })
  const cambiarModo = (prueba: boolean) => sql('UPDATE pago SET es_prueba = $2 WHERE id_suscripcion = $1', [suscripcion, prueba])
  await cambiarModo(false) // los pagos de estas pruebas son de prueba: así queda pagado «en el otro modo»
  try {
    await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(page).toHaveURL(/\/admin$/)
    await page.goto(`/admin/citas/${id}`)
    const gestion = page.getByRole('complementary', { name: 'Gestión de la cita' })
    await expect(gestion).toContainText('No se puede reprogramar: el plan de esta visita se pagó en otro modo de pago (de prueba o real).')
    await expect(gestion).toContainText('Puedes cambiar de profesional o cancelar la cita.')
    await expect(gestion.getByRole('button', { name: 'Reprogramar' })).toHaveCount(0)
    await expect(gestion.getByRole('button', { name: 'Cambiar profesional' })).toBeVisible()
    await expect(gestion.getByRole('button', { name: 'Cancelar cita' })).toBeVisible()
  } finally {
    await cambiarModo(true)
    await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
  }
})

test('cliente: con un plan pagado en el otro modo de pago no se ofrece «Reprogramar», se explica y puede cancelar', async ({ page }) => {
  const p = propietarioNuevo('otromodocli')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, nombreMascota())
  const suscripcion = await comprarPlan(token, idMascota, 1)
  const id = await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: suscripcion, id_servicio: 1, id_personal: 1, fecha: diaFuturo(13), hora_inicio: '10:00' })
  const cambiarModo = (prueba: boolean) => sql('UPDATE pago SET es_prueba = $2 WHERE id_suscripcion = $1', [suscripcion, prueba])
  await cambiarModo(false)
  try {
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page).toHaveURL(/\/cliente$/)
    await page.goto(`/cliente/citas/${id}`)
    const lateral = page.getByRole('complementary', { name: 'Profesional y gestión de la cita' })
    await expect(lateral).toContainText('Esta visita no se puede reprogramar: su plan se pagó en otro modo de pago (de prueba o real).')
    await expect(lateral).toContainText('Puedes cancelarla hasta')
    await expect(lateral.getByRole('button', { name: 'Reprogramar' })).toHaveCount(0)
    await expect(lateral.getByRole('button', { name: 'Cancelar cita' })).toBeVisible()
  } finally {
    await cambiarModo(true)
    await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
  }
})
