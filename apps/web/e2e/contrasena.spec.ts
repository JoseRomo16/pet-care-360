import { expect, test } from '@playwright/test'
import { propietarioNuevo } from './support/datos'

test('registro: 16 caracteres se rechazan con mensaje claro y 15 se aceptan', async ({ page }) => {
  const p = propietarioNuevo('clave15')
  await page.goto('/registro')
  await page.getByLabel('Nombres').fill(p.nombres)
  await page.getByLabel('Apellidos').fill(p.apellidos)
  await page.getByLabel('Número de documento').fill(p.documento)
  await page.getByLabel('Correo electrónico').fill(p.correo)
  await page.getByLabel('Celular').fill(p.celular)
  await page.getByRole('textbox', { name: 'Dirección' }).fill(p.direccion)
  await page.getByLabel('Ciudad').fill(p.ciudad)
  await page.getByRole('checkbox', { name: /Acepto los Términos y Condiciones/ }).check()
  await page.getByRole('checkbox', { name: /Autorizo el tratamiento de mis datos personales/ }).check()
  await page.getByRole('checkbox', { name: /Declaro ser mayor de 18 años/ }).check()
  const clave = page.getByLabel('Contraseña', { exact: true })

  await test.step('16 caracteres: la lista lo marca y el envío se rechaza', async () => {
    await clave.fill('Abcdefghijklmn12')
    await expect(page.getByText('Máximo 15 caracteres — cumplido')).toHaveCount(0)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(clave).toHaveAccessibleDescription(/Usa máximo 15 caracteres/)
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toHaveCount(0)
  })

  await test.step('15 caracteres: se crea la cuenta', async () => {
    await clave.fill('Abcdefghijklm12')
    await expect(page.getByText('Máximo 15 caracteres — cumplido')).toBeVisible()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  })
})
