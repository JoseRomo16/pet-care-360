import { expect, test } from '@playwright/test'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

const html = (page: import('@playwright/test').Page) => page.locator('html')

test('el modo oscuro se activa con el botón y persiste tras recargar y al volver a entrar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await iniciarSesion(page, DEMO.cliente.correo, DEMO.cliente.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  // Por defecto sigue al sistema (claro). El botón cicla Sistema → Claro → Oscuro.
  await expect(html(page)).toHaveAttribute('data-tema', 'claro')
  await page.getByRole('button', { name: /Apariencia: Sistema\. Cambiar a claro/ }).click()
  await page.getByRole('button', { name: /Apariencia: Claro\. Cambiar a oscuro/ }).click()
  await expect(html(page)).toHaveAttribute('data-tema', 'oscuro')
  await expect(html(page)).toHaveCSS('color-scheme', 'dark')

  await page.reload()
  await expect(html(page)).toHaveAttribute('data-tema', 'oscuro')

  // También en las pantallas públicas y tras cerrar sesión.
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/acceso$/)
  await expect(html(page)).toHaveAttribute('data-tema', 'oscuro')
})

test('con preferencia del sistema oscura, la app arranca en oscuro sin tocar nada', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/acceso')
  await expect(html(page)).toHaveAttribute('data-tema', 'oscuro')
})
