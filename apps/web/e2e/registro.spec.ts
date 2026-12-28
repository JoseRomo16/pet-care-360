import { expect, test } from '@playwright/test'
import { activacionDe, esperarCorreo } from './support/correo'
import { propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

test('registro con consentimientos, activación por correo real y primer acceso', async ({ page }) => {
  const p = propietarioNuevo('registro')

  await page.goto('/registro')
  await page.getByLabel('Nombres').fill(p.nombres)
  await page.getByLabel('Apellidos').fill(p.apellidos)
  await page.getByLabel('Número de documento').fill(p.documento)
  await page.getByLabel('Correo electrónico').fill(p.correo)
  await page.getByLabel('Celular').fill(p.celular)
  await page.getByRole('textbox', { name: 'Dirección' }).fill(p.direccion)
  // La ciudad ya no se escribe: con una sola ciudad de cobertura se informa «Atendemos en Pasto».
  await expect(page.getByTestId('ciudad-unica')).toContainText('Pasto')
  await page.getByLabel('Contraseña', { exact: true }).fill(p.contrasena)

  const terminos = page.getByRole('checkbox', { name: /Acepto los Términos y Condiciones/ })
  const datos = page.getByRole('checkbox', { name: /Autorizo el tratamiento de mis datos personales/ })
  const mayor = page.getByRole('checkbox', { name: /Declaro ser mayor de 18 años/ })
  const crear = page.getByRole('button', { name: 'Crear cuenta' })

  await test.step('sin marcar las casillas no se puede crear la cuenta', async () => {
    await expect(terminos).not.toBeChecked()
    await expect(datos).not.toBeChecked()
    await expect(mayor).not.toBeChecked()
    await crear.click()
    await expect(terminos).toHaveAccessibleDescription(/Acepta los Términos y Condiciones para continuar/)
    await expect(datos).toHaveAccessibleDescription(/Necesitamos tu autorización para continuar/)
    await expect(mayor).toHaveAccessibleDescription(/mayor de 18 años/)
    await expect(page).toHaveURL(/\/registro$/)
  })

  await test.step('con alguna casilla sin marcar tampoco', async () => {
    await terminos.check()
    await datos.check()
    await crear.click()
    await expect(mayor).toHaveAccessibleDescription(/mayor de 18 años/)
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toHaveCount(0)
    await datos.uncheck()
    await crear.click()
    await expect(datos).toHaveAccessibleDescription(/Necesitamos tu autorización para continuar/)
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toHaveCount(0)
  })

  await test.step('con las tres se crea y pide revisar el correo', async () => {
    await datos.check()
    await mayor.check()
    await crear.click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
    await expect(page.getByText(p.correo)).toBeVisible()
  })

  await test.step('antes de activar, el acceso está bloqueado', async () => {
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page.getByRole('alert').filter({ hasText: /activ/i })).toBeVisible()
    await expect(page).toHaveURL(/\/acceso$/)
  })

  await test.step('el correo llega a Mailpit y su enlace activa la cuenta y deja la sesión iniciada (sin pedir la contraseña otra vez)', async () => {
    const enlace = await activacionDe(p.correo)
    await page.goto(enlace)
    await expect(page.getByRole('heading', { name: 'Activa tu cuenta' })).toBeVisible()
    await page.getByLabel('Contraseña', { exact: true }).fill(p.contrasena)
    await page.getByRole('button', { name: 'Activar mi cuenta' }).click()
    await expect(page).toHaveURL(/\/cliente$/)
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
    // Llega también el correo de bienvenida.
    await esperarCorreo(p.correo, /Bienvenido a PetCare 360/)
  })

  await test.step('el enlace es de un solo uso', async () => {
    await page.goto(await activacionDe(p.correo))
    await page.getByLabel('Contraseña', { exact: true }).fill(p.contrasena)
    await page.getByRole('button', { name: 'Activar mi cuenta' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
  })

  await test.step('la sesión sigue iniciada al volver a abrir la app', async () => {
    await page.goto('/cliente')
    await expect(page).toHaveURL(/\/cliente$/)
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  })
})
