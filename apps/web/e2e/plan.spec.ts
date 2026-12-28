import { expect, test, type Page } from '@playwright/test'
import { agendarConPlan, clienteActivo, comprarPlan, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { cerrarSesion, iniciarSesion } from './support/sesion'

// Servicios del seed: 1 Consulta (veterinario, personal 1) · 2 Vacunación · 3 Baño (estilista, personal 2).
// Solo corren en el proyecto de escritorio (ver playwright.config.ts); cada una usa días y horas propios para no competir por horarios.

const escenario = async (etiqueta: string) => {
  const p = propietarioNuevo(etiqueta)
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  return { p, mascota, token, idMascota }
}

async function elegirConsulta(page: Page, mascota: string, dia: number, servicio = 'Consulta general') {
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
  await page.getByRole('group', { name: 'Día de la cita' }).getByRole('button').nth(dia).click()
  const horas = page.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
  await expect(horas.first()).toBeVisible()
  await horas.last().click()
  await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible()
}

async function pagarYAprobar(page: Page) {
  await expect(page).toHaveURL(/\/cliente\/pagos\/[\w-]+/)
  await page.getByRole('button', { name: 'Simular pago aprobado' }).click()
}

test('Planes: el ahorro sale del catálogo (Básico $20.000 · Integral $125.000) y cada uso muestra su equivalencia', async ({ page }) => {
  const { p } = await escenario('ahorro')
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/planes')
  await expect(page.getByText('Ahorras $ 20.000 (18 %) frente a pagar cada servicio por separado')).toBeVisible()
  await expect(page.getByText('Ahorras $ 125.000 (27 %) frente a pagar cada servicio por separado')).toBeVisible()
  await expect(page.getByText(/Cada uso equivale a \$\s49\.091/)).toBeVisible()
})

test('plan agotado: la opción del plan desaparece con el motivo, se paga la atención por separado y se puede comprar el plan otra vez', async ({ page }) => {
  const { p, mascota, token, idMascota } = await escenario('agotado')
  const sus = await comprarPlan(token, idMascota, 1)
  await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: sus, id_servicio: 1, id_personal: 1, fecha: diaFuturo(11), hora_inicio: '08:00' })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await test.step('Planes lo marca como Agotado y ofrece comprar otro', async () => {
    await page.goto('/cliente/planes')
    const tarjeta = page.getByRole('listitem').filter({ hasText: `Plan Básico para ${mascota}` })
    await expect(tarjeta.getByText('Vigente')).toBeVisible() // aún queda el baño
    await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: sus, id_servicio: 3, id_personal: 2, fecha: diaFuturo(11), hora_inicio: '08:00' })
    await page.reload()
    await expect(tarjeta.getByText('Agotado')).toBeVisible()
    await expect(tarjeta.getByText(/Ya usaste los 2 servicios incluidos/)).toBeVisible()
    await expect(tarjeta.getByRole('link', { name: 'Comprar Plan Básico otra vez', exact: true })).toBeVisible()
    await expect(tarjeta.getByRole('link', { name: 'Pagar una atención por separado' })).toBeVisible()
  })

  await test.step('Agendar no deja usar el plan: explica por qué y paga la atención', async () => {
    await elegirConsulta(page, mascota, 12)
    await expect(page.getByRole('radio', { name: /Usar mi plan/ })).toHaveCount(0)
    await expect(page.getByText(/No puedes usar tu plan para esta cita/)).toBeVisible()
    await expect(page.getByText(/Ya usaste las 1 consulta general incluidas en tu Plan Básico/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ver planes y comprar otro' })).toBeVisible()
    await page.getByRole('button', { name: /^Continuar al pago/ }).click()
    await pagarYAprobar(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Pago recibido: tu cita está programada' })).toBeVisible()
    await page.getByRole('link', { name: 'Ver mi cita' }).click()
    await expect(page.getByText('Programada').first()).toBeVisible()
  })

  await test.step('puede comprar el mismo plan otra vez y vuelve a estar Vigente', async () => {
    await page.goto('/cliente/planes')
    await page.getByRole('link', { name: 'Comprar Plan Básico otra vez', exact: true }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Plan Básico', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Pagar/ }).click()
    await pagarYAprobar(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Plan activado' })).toBeVisible()
    await page.goto('/cliente/planes')
    const tarjeta = page.getByRole('listitem').filter({ hasText: `Plan Básico para ${mascota}` })
    await expect(tarjeta.getByText('Vigente')).toBeVisible()
    await expect(tarjeta.getByText('Consulta general: 0 de 1 usada')).toBeVisible()
  })
})

test('plan vencido por fecha: Agendar y Planes lo dicen y se puede comprar otro plan', async ({ page }) => {
  const { p, mascota, token, idMascota } = await escenario('vencido')
  const sus = await comprarPlan(token, idMascota, 1)
  await sql(`UPDATE suscripcion SET fecha_inicio = CURRENT_DATE - 40, fecha_fin = CURRENT_DATE - 5 WHERE id_suscripcion = $1`, [sus])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await elegirConsulta(page, mascota, 13)
  await expect(page.getByRole('radio', { name: /Usar mi plan/ })).toHaveCount(0)
  await expect(page.getByText(/Tu Plan Básico venció el/)).toBeVisible()
  await expect(page.getByRole('radio', { name: /Pagar solo esta atención/ })).toBeChecked()

  await page.goto('/cliente/planes')
  const tarjeta = page.getByRole('listitem').filter({ hasText: `Plan Básico para ${mascota}` })
  await expect(tarjeta.getByText('Vencido')).toBeVisible()
  await expect(tarjeta.getByText(/Tu plan venció el/)).toBeVisible()
  await page.getByRole('link', { name: 'Elegir Plan Integral', exact: true }).or(page.getByRole('link', { name: 'Comprar Plan Integral', exact: true })).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan Integral', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Pagar/ }).click()
  await pagarYAprobar(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Plan activado' })).toBeVisible()
})

test('cancelar una cita del plan devuelve el uso; cancelar una pagada solicita la devolución y el administrador la cierra', async ({ page, browser }) => {
  const { p, mascota, token, idMascota } = await escenario('devolucion')
  const sus = await comprarPlan(token, idMascota, 1)
  const citaPlan = await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: sus, id_servicio: 3, id_personal: 2, fecha: diaFuturo(14), hora_inicio: '09:00' })
  const pagada = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(14), hora_inicio: '09:00' })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await test.step('cita del plan: el diálogo anuncia el uso devuelto', async () => {
    await page.goto(`/cliente/citas/${citaPlan}`)
    await page.getByRole('button', { name: 'Cancelar cita' }).first().click()
    const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta cita?' })
    await expect(dialogo.getByText('Se te devolverá 1 uso de tu Plan Básico.')).toBeVisible()
    await dialogo.getByRole('button', { name: 'Cancelar cita' }).click()
    await expect(page.getByText('Se te devolvió 1 uso de tu plan.')).toBeVisible()
  })

  await test.step('cita pagada: dice qué pasará con el dinero y deja la devolución en proceso', async () => {
    await page.goto(`/cliente/citas/${pagada.idCita}`)
    await page.getByRole('button', { name: 'Cancelar cita' }).first().click()
    const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta cita?' })
    await expect(dialogo.getByText(/Procesaremos tu devolución de \$\s60\.000/)).toBeVisible()
    await dialogo.getByRole('button', { name: 'Cancelar cita' }).click()
    const seccion = page.getByRole('heading', { name: 'Pago de la atención' })
    await expect(seccion).toBeVisible()
    await expect(page.getByText('En proceso').first()).toBeVisible()
  })

  await test.step('el administrador ve la devolución y la marca como devuelta', async () => {
    const ctx = await browser.newContext()
    const admin = await ctx.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto('/admin/devoluciones')
    await expect(admin.getByRole('heading', { level: 1, name: 'Devoluciones' })).toBeVisible()
    const fila = admin.getByRole('listitem').filter({ hasText: pagada.referencia })
    await expect(fila.getByText('Pendiente manual')).toBeVisible()
    await fila.getByRole('button', { name: 'Marcar como devuelta' }).click()
    const dialogo = admin.getByRole('dialog', { name: 'Marcar como devuelta' })
    await expect(dialogo.getByRole('button', { name: 'Marcar como devuelta' })).toBeDisabled()
    await dialogo.getByLabel('Cómo se devolvió').fill('Anulación manual en el panel de la pasarela')
    await dialogo.getByRole('button', { name: 'Marcar como devuelta' }).click()
    await expect(fila.getByText('Procesada')).toBeVisible()
    await ctx.close()
  })

  await test.step('el cliente ve la devolución procesada', async () => {
    await page.goto(`/cliente/citas/${pagada.idCita}`)
    await expect(page.getByText('Procesada').first()).toBeVisible()
    await expect(page.getByText(/Devolvimos \$\s60\.000/)).toBeVisible()
    await cerrarSesion(page)
  })
  void mascota
})

test('plan anual: se compra por la interfaz (pago único de $1.122.000), trae 4 veces el Integral y consume visitas', async ({ page }) => {
  const { p, mascota, token, idMascota } = await escenario('anual')
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await test.step('el catálogo ofrece el anual y el Integral sigue siendo el recomendado', async () => {
    await page.goto('/cliente/planes')
    await expect(page.getByRole('link', { name: 'Elegir Plan Integral Anual', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Elegir Plan Básico Anual', exact: true })).toBeVisible()
  })

  await test.step('compra con la pasarela simulada', async () => {
    await page.getByRole('link', { name: 'Elegir Plan Integral Anual', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Plan Integral Anual', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Tarjeta/ }).click()
    await page.getByRole('button', { name: /^Pagar/ }).click()
    await pagarYAprobar(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Plan activado' })).toBeVisible()
    await expect(page.getByText(/1\.122\.000/).first()).toBeVisible()
  })

  const filas = await sql<{ id_suscripcion: number; fecha_inicio: string; fecha_fin: string }>(
    `SELECT id_suscripcion, fecha_inicio::text, fecha_fin::text FROM suscripcion WHERE id_mascota = $1 AND estado = 'Activa'`, [idMascota])
  expect(filas).toHaveLength(1)
  expect((Date.parse(filas[0].fecha_fin) - Date.parse(filas[0].fecha_inicio)) / 86_400_000).toBe(365)

  await test.step('consumo: agendar con el plan resta una unidad de 12 consultas', async () => {
    await agendarConPlan(token, { id_mascota: idMascota, id_suscripcion: filas[0].id_suscripcion, id_servicio: 1, id_personal: 1, fecha: diaFuturo(13), hora_inicio: '08:00' })
    await page.goto('/cliente/planes')
    const tarjeta = page.getByRole('listitem').filter({ hasText: `Plan Integral Anual para ${mascota}` })
    await expect(tarjeta.getByText('Consulta general: 1 de 12 usadas')).toBeVisible()
    await expect(tarjeta.getByText('Vacunación: 0 de 8 usadas')).toBeVisible()
    await expect(tarjeta.getByText('Desparasitación: 0 de 4 usadas')).toBeVisible()
  })
})
