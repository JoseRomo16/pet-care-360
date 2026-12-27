import { expect, test } from '@playwright/test'
import { clienteActivo } from './support/api'
import { enlaceDelCorreo, esperarCorreo } from './support/correo'
import { propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

test('recuperar contraseña: enlace por correo, nueva contraseña y acceso con ella', async ({ page }) => {
  const p = propietarioNuevo('recupera')
  await clienteActivo(p)
  const nueva = 'NuevaClave2027y'

  await page.goto('/acceso')
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Recupera tu contraseña' })).toBeVisible()
  await page.getByLabel('Correo electrónico').fill(p.correo)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  await expect(page.getByText('Si el correo está registrado, te enviamos un enlace')).toBeVisible()

  const correo = await esperarCorreo(p.correo, /Restablece tu contraseña/)
  await page.goto(enlaceDelCorreo(correo, '/restablecer'))
  await expect(page.getByRole('heading', { level: 1, name: 'Crea una nueva contraseña' })).toBeVisible()
  await page.getByLabel('Nueva contraseña').fill(nueva)
  await page.getByLabel('Confirma la contraseña').fill(nueva)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByText('Contraseña actualizada. Ya puedes iniciar sesión.')).toBeVisible()

  // La contraseña anterior ya no sirve; la nueva sí.
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page.getByRole('alert')).toContainText('Credenciales inválidas')
  await iniciarSesion(page, p.correo, nueva)
  await expect(page.getByRole('heading', { level: 1, name: /^Hola, / })).toBeVisible()
})

test('un enlace de restablecimiento ya usado se rechaza', async ({ page }) => {
  const p = propietarioNuevo('reusa')
  await clienteActivo(p)
  await page.goto('/recuperar')
  await page.getByLabel('Correo electrónico').fill(p.correo)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  const enlace = enlaceDelCorreo(await esperarCorreo(p.correo, /Restablece tu contraseña/), '/restablecer')
  for (const clave of ['PrimeraClave2027a', 'SegundaClave2027b']) {
    await page.goto(enlace)
    await page.getByLabel('Nueva contraseña').fill(clave)
    await page.getByLabel('Confirma la contraseña').fill(clave)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()
    if (clave.startsWith('Primera')) await expect(page.getByText('Contraseña actualizada')).toBeVisible()
    else await expect(page.getByRole('alert')).toBeVisible()
  }
})
