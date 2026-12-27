import { expect, test } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

test('primera mascota con autorización de salud, cita agendada de punta a punta y visible en Citas', async ({ page }, info) => {
  const movil = info.project.name === 'movil'
  const p = propietarioNuevo('cliente')
  const mascota = nombreMascota()
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await test.step('la primera mascota exige la autorización de datos de salud', async () => {
    await page.goto('/cliente/mascotas/nueva')
    await page.getByLabel('Nombre', { exact: true }).fill(mascota)
    const autorizo = page.getByRole('checkbox', { name: /Autorizo el tratamiento de los datos de salud de mi mascota/ })
    await expect(autorizo).not.toBeChecked()
    await page.getByRole('button', { name: 'Registrar mascota' }).click()
    await expect(autorizo).toHaveAccessibleDescription(/Necesitamos tu autorización para registrar a tu mascota/)
    await autorizo.check()
    await page.getByRole('button', { name: 'Registrar mascota' }).click()
    await expect(page.getByRole('heading', { level: 1, name: mascota })).toBeVisible()
  })

  await test.step('la segunda mascota ya no vuelve a pedirla', async () => {
    await page.goto('/cliente/mascotas/nueva')
    await expect(page.getByRole('button', { name: 'Registrar mascota' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /datos de salud de mi mascota/ })).toHaveCount(0)
  })

  // Servicios y personal distintos por proyecto: el escritorio y el móvil corren en paralelo y no deben competir por el mismo horario.
  const servicio = movil ? 'Consulta general' : 'Baño y peluquería'
  await test.step('agenda la cita en tres pasos', async () => {
    await page.goto('/cliente/agendar')
    await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
    await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
    const horas = page.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
    await expect(horas.first()).toBeVisible()
    await (movil ? horas.last() : horas.first()).click()
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible()
    await page.getByRole('button', { name: 'Confirmar cita' }).click()
    await expect(page).toHaveURL(/\/cliente\/citas\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: servicio })).toBeVisible()
  })

  await test.step('la cita aparece en «Mis citas» como programada', async () => {
    await page.goto('/cliente/citas')
    await expect(page.getByRole('heading', { level: 1, name: 'Mis citas' })).toBeVisible()
    const fila = page.getByRole('link').filter({ hasText: mascota }).filter({ hasText: servicio })
    await expect(fila).toBeVisible()
    await expect(fila).toContainText('Programada')
  })

  await test.step('la reprograma a otro día desde el detalle', async () => {
    await page.getByRole('link').filter({ hasText: mascota }).filter({ hasText: servicio }).click()
    await expect(page).toHaveURL(/\/cliente\/citas\/\d+$/)
    await page.getByRole('button', { name: 'Reprogramar' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Reprogramar cita' })
    await expect(dialogo).toBeVisible()
    await dialogo.getByRole('group', { name: 'Día de la cita' }).getByRole('button').nth(3).click()
    const horas = dialogo.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
    await expect(horas.first()).toBeVisible()
    await horas.first().click()
    await expect(dialogo.getByText(/Nuevo horario:/)).toBeVisible()
    await dialogo.getByRole('button', { name: 'Confirmar nuevo horario' }).click()
    await expect(dialogo).toBeHidden()
    // El aviso aparece en el toast y en la región viva de lectores de pantalla: basta con el primero.
    await expect(page.getByText('Cita reprogramada').first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: servicio })).toBeVisible()
  })
})

test('plan de bienestar: pago con la pasarela simulada hasta quedar activo', async ({ page }) => {
  const p = propietarioNuevo('plan')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await page.goto('/cliente/planes')
  await page.getByRole('link', { name: 'Elegir Plan Básico' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan Básico' })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(`^${mascota}`) })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Tarjeta/ }).click()
  await page.getByRole('button', { name: /^Pagar/ }).click()

  await expect(page).toHaveURL(/\/cliente\/pagos\/[\w-]+/)
  await expect(page.getByRole('heading', { level: 1, name: 'Estamos confirmando tu pago' })).toBeVisible()
  // El plan NO se activa solo por llegar a esta pantalla: hace falta la confirmación (aquí, el simulador del webhook).
  await page.getByRole('button', { name: 'Simular pago aprobado' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan activado' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Comprobante de pago' })).toBeVisible()

  await page.goto('/cliente/planes')
  await expect(page.getByRole('heading', { name: 'Tus planes' })).toBeVisible()
  await expect(page.getByText(`Plan Básico para ${mascota}`)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Historial de pagos' })).toBeVisible()
})
