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

test.describe('Planes de la portada', () => {
  test('tres tarjetas con el Integral recomendado y el selector Anual con precios de la API', async ({ page }) => {
    await page.goto('/')
    const planes = page.locator('#planes')
    await expect(planes.getByRole('heading', { level: 3 })).toHaveText(['Por visita', 'Plan Básico', 'Plan Integral'])
    await expect(planes.getByText('Recomendado')).toBeVisible()
    await expect(planes.getByText('$ 90.000')).toBeVisible()
    await expect(planes.getByText('$ 330.000')).toBeVisible()
    await planes.getByRole('radio', { name: /Anual/ }).click()
    await expect(planes.getByText('$ 918.000')).toBeVisible()
    await expect(planes.getByText('$ 1.122.000')).toBeVisible()
    await expect(planes.getByText(/Pago único: no se renueva solo/).first()).toBeVisible()
    // «Por visita» no cambia con el selector.
    await expect(planes.getByText('Desde', { exact: true })).toBeVisible()
    await planes.getByRole('radio', { name: 'Por periodo' }).click()
    await expect(planes.getByText('$ 330.000')).toBeVisible()
  })

  test('en móvil las tarjetas se apilan con el Integral primero y no hay scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const y = (nombre: string) => page.locator('#planes').getByRole('heading', { level: 3, name: nombre }).evaluate((e) => e.getBoundingClientRect().top)
    expect(await y('Plan Integral')).toBeLessThan(await y('Por visita'))
    expect(await y('Plan Básico')).toBeLessThan(await y('Por visita'))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('la navegación flotante no tapa el título y «Reservar» guarda la elección y lleva al registro', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 })
    await page.goto('/')
    const nav = await page.locator('.e-nav').boundingBox()
    const h1 = await page.getByRole('heading', { level: 1 }).boundingBox()
    expect(nav!.y + nav!.height).toBeLessThanOrEqual(h1!.y)
    await page.getByRole('button', { name: 'Reservar', exact: true }).first().click()
    await page.getByRole('radio', { name: /Vacunación/ }).click()
    await page.getByRole('button', { name: 'Crear cuenta y continuar' }).click()
    await expect(page).toHaveURL(/\/registro$/)
    expect(await page.evaluate(() => localStorage.getItem('petcare.reserva.v1'))).toContain('Vacunación')
  })
})

test('Ayuda: explica la política y ofrece el correo de soporte, sin inventar teléfono ni WhatsApp', async ({ page }) => {
  await page.goto('/ayuda')
  await expect(page.getByRole('heading', { level: 1, name: 'Ayuda' })).toBeVisible()
  await expect(page.getByText(/hasta 2 horas antes/).first()).toBeVisible()
  await expect(page.getByText(/espera 15 minutos/)).toBeVisible()
  // landing/contacto.ts trae solo el correo: es el único canal que se pinta; teléfono y WhatsApp siguen vacíos y no aparecen.
  await expect(page.getByRole('link', { name: 'petcare360.soporte@gmail.com' })).toHaveAttribute('href', 'mailto:petcare360.soporte@gmail.com')
  await expect(page.getByText('Estamos habilitando nuestro canal de contacto.')).toHaveCount(0)
  await expect(page.locator('a[href^="tel:"], a[href*="wa.me"]')).toHaveCount(0)
  // Explica cómo reservar: Pasto, 2 horas de anticipación y que el traslado no se suma a la duración.
  await expect(page.getByText(/solo atendemos en Pasto/i).first()).toBeVisible()
  await expect(page.getByText(/2 horas de anticipación/).first()).toBeVisible()
})
