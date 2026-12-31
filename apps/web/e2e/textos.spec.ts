import { expect, test } from '@playwright/test'
import { elDia, hora, horaPartes, hoyISO, NOMBRE_ESPECIE, sumarDias } from '../src/lib/format'
import { planParaServicio } from '../src/lib/planes'
import type { Suscripcion } from '../src/lib/types'
import { elegirDia } from './support/calendario'
import { clienteActivo, comprarPlan, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// A6: horas que no se parten, «Perro / Gato / Otra» en la interfaz, «mañana» sin «el» y plurales.

test('la hora no se parte: todos sus espacios son de no separación', () => {
  expect(hora('10:40:00')).toBe('10:40\u00a0a.\u00a0m.')
  expect(horaPartes('14:05:00')).toEqual({ valor: '2:05', sufijo: 'p.\u00a0m.' })
})

test('nombres de especie y «el» solo delante de una fecha', () => {
  expect(NOMBRE_ESPECIE).toEqual({ Canino: 'Perro', Felino: 'Gato', Otro: 'Otra' })
  expect(elDia(hoyISO())).toBe('hoy')
  expect(elDia(sumarDias(hoyISO(), 1))).toBe('mañana')
  expect(elDia('2030-01-05')).toMatch(/^el sábado,? 5 de enero$/)
})

test('la agenda y la ficha dicen «Perro», no «Canino»', async ({ page }) => {
  const nombre = nombreMascota()
  const { token } = await clienteActivo(propietarioNuevo('especie'))
  const id = await citaConfirmadaEn(await registrarMascota(token, nombre), 'Calle 1', { minutos: 3 * 24 * 60 })
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  const fila = page.getByRole('link').filter({ hasText: `para ${nombre}` }).first()
  await expect(fila).toContainText('Perro')
  await expect(fila).not.toContainText('Canino')
  await page.goto(`/personal/citas/${id}`)
  await expect(page.locator('.pc-tarjeta__meta').first()).toHaveText('Perro')
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})

test('cambiar profesional de una visita de mañana no dice «el mañana»', async ({ page }) => {
  const { token } = await clienteActivo(propietarioNuevo('manana'))
  const id = await citaConfirmadaEn(await registrarMascota(token, nombreMascota()), 'Calle 1', { fecha: sumarDias(hoyISO(), 1), hora: '17:00' })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto(`/admin/citas/${id}`)
  await page.getByRole('button', { name: 'Cambiar profesional' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Cambiar profesional' })
  await expect(dialogo).toContainText('La visita sigue mañana a las 5:00 p. m.')
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})

test('finanzas: «Falta 1 visita sin porcentaje», en singular', async ({ page }) => {
  await page.route('**/finanzas/profesionales?**', async (ruta) => {
    const respuesta = await ruta.fetch()
    const json = await respuesta.json()
    json.profesionales.forEach((f: { saldo: { sin_definir: number } }, i: number) => { f.saldo.sin_definir = i === 0 ? 1 : 0 })
    await ruta.fulfill({ response: respuesta, json })
  })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/admin/finanzas?vista=profesionales')
  const cifras = page.getByRole('list', { name: 'Cifras de profesionales' })
  await expect(cifras).toContainText('Falta 1 visita sin porcentaje')
})

test('el motivo del plan concuerda en número y no dice «el mañana»', () => {
  const plan = (incluidos: number, restantes: number, extra: Partial<Suscripcion> = {}): Suscripcion => ({
    id_suscripcion: 1, id_mascota: 1, mascota: 'Rocky', id_plan: 1, plan: 'Plan Básico', fecha_inicio: hoyISO(), fecha_fin: sumarDias(hoyISO(), 20),
    estado: 'Activa', usos_incluidos: incluidos, usos_restantes: restantes, estado_efectivo: 'Vigente', vigencia_restante_dias: 20,
    usos_por_servicio: [{ id_servicio: 1, nombre: 'Consulta general', incluidos, usados: incluidos - restantes, restantes }], ...extra,
  })
  const motivo = (s: Suscripcion, fecha?: string) => planParaServicio([s], 1, { id_servicio: 1, nombre: 'Consulta general' }, fecha).motivo
  expect(motivo(plan(1, 0))).toBe('Ya usaste la atención de consulta general incluida en tu Plan Básico.')
  expect(motivo(plan(3, 0))).toBe('Ya usaste las 3 atenciones de consulta general incluidas en tu Plan Básico.')
  const manana = sumarDias(hoyISO(), 1)
  expect(motivo(plan(1, 1, { fecha_fin: manana }), sumarDias(hoyISO(), 5))).toBe('Tu Plan Básico vence mañana: elige un día hasta esa fecha para usarlo.')
  expect(motivo(plan(1, 1, { fecha_fin: '2020-01-04', estado_efectivo: 'Vencido' }))).toMatch(/^Tu Plan Básico venció el sábado,? 4 de enero\.$/)
})

test('cliente: «Otra» y «Perro» en Inicio, Mis mascotas y Programar cita, y una sola forma de nombrar la acción', async ({ page }) => {
  const p = propietarioNuevo('especies')
  const { token } = await clienteActivo(p)
  const [perro, otra] = [nombreMascota(), nombreMascota()]
  await registrarMascota(token, perro)
  const idOtra = await registrarMascota(token, otra)
  await sql(`UPDATE mascota SET especie = 'Otro' WHERE id_mascota = $1`, [idOtra])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await expect(page.getByRole('main').getByRole('link', { name: 'Programar cita' }).first()).toBeVisible()
  await expect(page.getByText('Agendar visita')).toHaveCount(0)
  for (const ruta of ['/cliente', '/cliente/mascotas', '/cliente/agendar']) {
    await page.goto(ruta)
    const fila = (nombre: string) => page.getByRole(ruta === '/cliente/agendar' ? 'button' : 'link').filter({ hasText: nombre })
    await expect(fila(perro), ruta).toContainText('Perro')
    await expect(fila(otra), ruta).toContainText(/Otra(?! especie)/)
  }
  await page.goto(`/cliente/mascotas/${idOtra}`)
  await expect(page.getByRole('heading', { level: 1, name: otra })).toBeVisible()
  await expect(page.locator('.pc-encabezado__sub')).toHaveText(/^Otra(?! especie)/)
})

test('cliente: un uso, un día, un horario y un servicio van en singular', async ({ page }) => {
  const p = propietarioNuevo('singular')
  const { token } = await clienteActivo(p)
  const mascota = nombreMascota()
  const idSus = await comprarPlan(token, await registrarMascota(token, mascota), 1)
  await sql('UPDATE suscripcion SET fecha_fin = $2 WHERE id_suscripcion = $1', [idSus, sumarDias(hoyISO(), 1)])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await page.goto('/cliente/planes')
  const tarjeta = page.getByRole('listitem').filter({ hasText: `Plan Básico para ${mascota}` })
  await expect(tarjeta).toContainText('Vence mañana · queda 1 día')
  await expect(tarjeta.getByText('Queda 1', { exact: true })).toHaveCount(2)

  await sql('UPDATE suscripcion SET fecha_fin = $2 WHERE id_suscripcion = $1', [idSus, sumarDias(hoyISO(), 60)])
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  await (await elegirDia(page, { desde: 8 })).last().click()
  await expect(page.getByText(/Te queda 1 de 1 consulta general/)).toBeVisible()

  // Una sola hora libre en todos los días.
  await page.route('**/citas/disponibilidad?**', async (ruta) => {
    const respuesta = await ruta.fetch()
    const json = await respuesta.json()
    json.horarios.forEach((h: { disponible: boolean }, i: number) => { h.disponible = i === 0 })
    await ruta.fulfill({ response: respuesta, json })
  })
  await page.reload()
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  await elegirDia(page, { desde: 8 })
  await expect(page.getByText(/^1 horario libre para/)).toBeVisible()

  // Un plan de un solo servicio, ya usado.
  await page.route('**/suscripciones', async (ruta) => {
    const respuesta = await ruta.fetch()
    const json = await respuesta.json()
    json.forEach((s: Suscripcion) => {
      s.estado_efectivo = 'Agotado'
      s.usos_por_servicio = [{ ...s.usos_por_servicio[0], incluidos: 1, usados: 1, restantes: 0 }]
    })
    await ruta.fulfill({ response: respuesta, json })
  })
  await page.goto('/cliente/planes')
  await expect(tarjeta).toContainText('Ya usaste el servicio incluido.')
})

test('cliente: a un minuto de llegar se anuncia «Falta 1 minuto»', async ({ page }) => {
  const p = propietarioNuevo('minuto')
  const { token } = await clienteActivo(p)
  const id = await citaConfirmadaEn(await registrarMascota(token, nombreMascota()), 'Calle 1', { minutos: 20 })
  await page.route(`**/citas/${id}`, async (ruta) => {
    const respuesta = await ruta.fetch()
    const json = await respuesta.json()
    const ahora = Date.now()
    await ruta.fulfill({ response: respuesta, json: { ...json, en_camino_desde: new Date(ahora - 600_000).toISOString(), llegada_estimada: new Date(ahora + 50_000).toISOString() } })
  })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await expect(page.getByRole('progressbar', { name: /^Avance del trayecto/ })).toHaveAttribute('aria-valuetext', 'Falta 1 minuto')
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})
