import { expect, test } from '@playwright/test'

test('la portada pública se muestra con su llamada al registro', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'El veterinario toca a tu puerta.' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Política de (Tratamiento de )?Datos|Privacidad/i }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: /Términos/i }).first()).toBeVisible()
})

test('Política de datos y Términos cargan con su contenido', async ({ page }) => {
  await page.goto('/privacidad')
  await expect(page.getByRole('heading', { level: 1, name: 'Política de Tratamiento de Datos Personales' })).toBeVisible()
  await page.goto('/terminos')
  await expect(page.getByRole('heading', { level: 1, name: 'Términos y Condiciones' })).toBeVisible()
})

for (const ruta of ['/cliente', '/cliente/citas', '/cliente/agendar', '/personal', '/admin', '/admin/catalogo']) {
  test(`ruta protegida ${ruta} sin sesión redirige a /acceso`, async ({ page }) => {
    await page.goto(ruta)
    await expect(page).toHaveURL(/\/acceso$/)
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
  })
}

test('una ruta inexistente sin sesión muestra la página 404 con enlace al acceso', async ({ page }) => {
  await page.goto('/no-existe')
  await expect(page).toHaveURL(/\/no-existe$/)
  await expect(page.getByRole('heading', { level: 1, name: 'No encontramos esta página' })).toBeVisible()
  await page.getByRole('link', { name: 'Ir a iniciar sesión' }).click()
  await expect(page).toHaveURL(/\/acceso$/)
})
