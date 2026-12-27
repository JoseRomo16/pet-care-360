import { expect, test } from '@playwright/test'
import { clienteActivo } from './support/api'
import { propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// PNG de 1×1 px generado en línea: no hay archivos pesados en el repositorio.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('foto de perfil: subir, ver, cambiar de tipo inválido y quitar', async ({ page }) => {
  const p = propietarioNuevo('foto')
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: /^Hola, / })).toBeVisible()
  await page.goto('/cliente/perfil')

  const entrada = page.locator('input[type="file"]')
  await entrada.setInputFiles({ name: 'texto.txt', mimeType: 'text/plain', buffer: Buffer.from('no soy una imagen') })
  await expect(page.getByRole('alert').filter({ hasText: 'Elige una imagen JPG, PNG o WebP' })).toBeVisible()

  await entrada.setInputFiles({ name: 'mini.png', mimeType: 'image/png', buffer: PNG })
  const dialogo = page.getByRole('dialog', { name: 'Ajusta tu foto' })
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: 'Guardar foto' }).click()
  await expect(page.locator('.pc-aviso', { hasText: 'Foto actualizada' })).toBeVisible()
  await expect(dialogo).toBeHidden()

  await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Cambiar foto' })).toBeVisible()

  await page.getByRole('button', { name: 'Quitar' }).click()
  await expect(page.locator('.pc-aviso', { hasText: 'Foto eliminada' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Subir foto' })).toBeVisible()
})
