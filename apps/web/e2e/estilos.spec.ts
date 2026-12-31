import { expect, test, type Locator } from '@playwright/test'
import { elegirDia } from './support/calendario'
import { clienteActivo, comprarPlan, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// Estilos que se comprueban con la página ya pintada: visibilidad, contraste y posición.

test('A3 · en la tabla de Citas el estado se ve una sola vez por fila, a cualquier ancho', async ({ page }) => {
  const nombre = nombreMascota()
  const { token } = await clienteActivo(propietarioNuevo('chip'))
  const id = await citaConfirmadaEn(await registrarMascota(token, nombre), 'Calle 1', { minutos: 0 })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  for (const ruta of ['/admin', '/admin/citas']) {
    await page.goto(ruta)
    const fila = page.getByRole('row').filter({ hasText: nombre })
    for (const width of [1280, 1920, 1024, 800, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(fila).toHaveCount(1)
      await expect(fila.getByText('Confirmada', { exact: true }).filter({ visible: true }), `${ruta} a ${width} px`).toHaveCount(1)
    }
    // Sin la columna Estado, el chip va en su propia línea (en flex: el segundo aviso no se pega al primero).
    await expect(fila.locator('.pc-citas__chip')).toHaveCSS('display', 'flex')
  }
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})

/** Contraste WCAG entre el color del texto y su fondo real (el primero opaco hacia arriba), con los colores computados. */
const contraste = (texto: Locator) => texto.evaluate((el) => {
  const rgba = (c: string) => { const [r, g, b, a = 1] = c.match(/[\d.]+/g)!.map(Number); return { rgb: [r, g, b], a } }
  let base: Element | null = el
  while (base && rgba(getComputedStyle(base).backgroundColor).a < 1) base = base.parentElement
  const luz = (c: string) => {
    const [r, g, b] = rgba(c).rgb.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [a, b] = [luz(getComputedStyle(el).color), luz(getComputedStyle(base!).backgroundColor)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
})

test('A7 · «Sin costo adicional» se lee bien sobre la forma de pago elegida, en claro y en oscuro', async ({ page }) => {
  const p = propietarioNuevo('contraste')
  const nombre = nombreMascota()
  const { token } = await clienteActivo(p)
  await comprarPlan(token, await registrarMascota(token, nombre), 1)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${nombre}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  await (await elegirDia(page, { desde: 9 })).last().click()
  const ahorro = page.getByText('Sin costo adicional', { exact: true })
  for (const [colorScheme, tema] of [['light', 'claro'], ['dark', 'oscuro']] as const) {
    await page.emulateMedia({ colorScheme })
    await expect(page.locator('html')).toHaveAttribute('data-tema', tema)
    for (const opcion of [/Usar mi plan/, /Pagar solo esta atención/]) {
      await page.getByRole('radio', { name: opcion }).check()
      await expect.poll(() => contraste(ahorro), { message: `${tema}, elegida ${opcion}`, timeout: 3000 }).toBeGreaterThanOrEqual(4.5)
    }
  }
})
