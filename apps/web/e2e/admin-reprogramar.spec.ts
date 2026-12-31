import { expect, test } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn } from './support/bd'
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

  await page.goto(`/admin/citas/${iniciada}`)
  await expect(gestion.getByText('El plazo para reprogramar ya pasó. Puedes cancelar la cita.')).toBeVisible()
  await expect(reprogramar).toHaveCount(0)
  await expect(gestion.getByRole('button', { name: 'Cambiar profesional' })).toHaveCount(0)
})
