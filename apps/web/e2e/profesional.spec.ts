import { expect, test } from '@playwright/test'
import { profesionalInvitado } from './support/api'
import { invitacionDe } from './support/correo'
import { propietarioNuevo } from './support/datos'
import { cerrarSesion, iniciarSesion } from './support/sesion'

test('profesional creado por la administración: invitación, contraseña propia y primer acceso', async ({ page }) => {
  const p = propietarioNuevo('profesional')
  await profesionalInvitado(p)

  await test.step('antes de activar no puede entrar', async () => {
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page).toHaveURL(/\/acceso$/)
  })

  await test.step('el enlace del correo le deja elegir su contraseña, con requisitos en vivo', async () => {
    await page.goto(await invitacionDe(p.correo))
    await expect(page.getByRole('heading', { name: 'Activa tu cuenta' })).toBeVisible()
    const campo = page.getByLabel('Nueva contraseña', { exact: true })
    const requisitos = page.getByRole('list', { name: 'Requisitos de la contraseña' })
    const activar = page.getByRole('button', { name: 'Activar y guardar contraseña' })

    await campo.fill('abc')
    await expect(requisitos).toContainText('Un número — pendiente')
    await expect(activar).toBeDisabled()
    await campo.fill(p.contrasena)
    await expect(requisitos).toContainText('Un número — cumplido')
    await expect(requisitos).toContainText('Al menos 8 caracteres — cumplido')

    // «Mostrar contraseña» alterna el tipo del campo y expone su estado.
    const ojo = page.getByRole('button', { name: 'Mostrar contraseña' })
    await expect(campo).toHaveAttribute('type', 'password')
    await ojo.click()
    await expect(campo).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: 'Ocultar contraseña' })).toHaveAttribute('aria-pressed', 'true')

    await expect(activar).toBeEnabled()
    await activar.click()
    // Entra directo con la contraseña que acaba de elegir, sin escribirla de nuevo.
    await expect(page).toHaveURL(/\/personal$/)
  })

  await test.step('la contraseña que eligió también sirve para volver a entrar', async () => {
    await cerrarSesion(page)
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page).toHaveURL(/\/personal$/)
  })
})
