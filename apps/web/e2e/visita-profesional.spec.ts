import { expect, test, type Locator, type Page } from '@playwright/test'
import { avisoPesoPocoComun, leerPeso, PESO_MAXIMO_KG } from '../src/lib/peso'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// La visita del profesional: horas límite con su día (A5) los datos imposibles o raros (A2) y «Marcar realizada» con confirmación (B2).

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

const paso = (dialogo: Locator, nombre: string) =>
  dialogo.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: nombre }).click()

async function mascotaNueva() {
  const nombre = nombreMascota()
  const { token } = await clienteActivo(propietarioNuevo('visita'))
  return { nombre, id: await registrarMascota(token, nombre) }
}

async function entrarComoVeterinario(page: Page) {
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
}

test('A5 · en una visita de otro día las horas límite dicen el día', async ({ page }) => {
  const m = await mascotaNueva()
  const fecha = masDias(hoyBogota(), 5)
  const id = await citaConfirmadaEn(m.id, 'Calle 1', { fecha, hora: '09:00' })
  const dia = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${fecha}T12:00:00Z`)).replace(',', '')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${id}`)
  const atencion = page.getByRole('complementary', { name: 'Atención' })
  await expect(atencion).toContainText(`Podrás marcarla como realizada desde el ${dia}, 9:00 a. m., la hora de inicio.`)
  await atencion.getByRole('button', { name: 'Más opciones' }).click()
  const opciones = page.getByRole('dialog', { name: 'Más opciones' })
  await expect(opciones).toContainText(`No atendida: disponible desde el ${dia}, 9:15 a. m.`)
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})

test('A2 · el peso imposible se rechaza y el poco común pide confirmar, según la especie', () => {
  expect(PESO_MAXIMO_KG).toBe(200)
  expect(leerPeso('450').error).toContain('máximo 200 kg')
  expect(leerPeso('12,5')).toEqual({ valor: 12.5 })
  for (const [kg, especie] of [[0.4, 'Canino'], [81, 'Canino'], [0.1, 'Felino'], [13, 'Felino'], [51, 'Otro']] as const) {
    expect(avisoPesoPocoComun(kg, especie), `${especie} ${kg}`).toContain('poco común')
  }
  for (const [kg, especie] of [[0.5, 'Canino'], [80, 'Canino'], [0.2, 'Felino'], [12, 'Felino'], [50, 'Otro']] as const) {
    expect(avisoPesoPocoComun(kg, especie), `${especie} ${kg}`).toBeUndefined()
  }
})

test('A2 · próximo control después de la visita y nunca en el pasado; el peso raro se guarda al segundo intento', async ({ page }) => {
  const m = await mascotaNueva()
  const fecha = masDias(hoyBogota(), -3)
  const id = await citaConfirmadaEn(m.id, 'Calle 1', { fecha, hora: '09:00' })
  await sql(`UPDATE cita SET estado = 'Realizada' WHERE id_cita = $1`, [id])
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${id}`)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  const dialogo = page.getByRole('dialog', { name: `Tratamiento de ${m.nombre}` })
  await paso(dialogo, 'Recomendaciones')
  await expect(dialogo.getByLabel('Próximo control')).toHaveAttribute('min', hoyBogota()) // visita de hace 3 días: no se propone una fecha que ya pasó
  await paso(dialogo, 'Tratamiento')
  await dialogo.getByLabel('Descripción').fill('Control sin novedad.')
  await paso(dialogo, 'Valoración')
  const peso = dialogo.getByLabel('Peso (kg)')
  const guardar = dialogo.getByRole('button', { name: 'Guardar tratamiento' })

  await peso.fill('90')
  await guardar.click()
  await expect(peso).toHaveAccessibleDescription(/90 kg es un peso poco común para un perro/)
  await expect(peso).toBeFocused()
  // Otro valor raro vuelve a avisar: la confirmación es del valor que se vio.
  await peso.fill('95')
  await guardar.click()
  await expect(peso).toHaveAccessibleDescription(/95 kg es un peso poco común/)
  expect(await sql('SELECT 1 FROM tratamiento WHERE id_cita = $1', [id])).toHaveLength(0)

  await guardar.click()
  await expect(page.getByText('Tratamiento registrado', { exact: true }).first()).toBeVisible()
  const [fila] = await sql<{ peso_kg: string }>(
    'SELECT p.peso_kg FROM mascota p WHERE p.id_mascota = $1', [m.id])
  expect(Number(fila.peso_kg)).toBe(95)
})

test('B2 · «Marcar realizada» pide confirmar antes de enviar', async ({ page }) => {
  const m = await mascotaNueva()
  const id = await citaConfirmadaEn(m.id, 'Calle 1', { minutos: -5 })
  const estado = async () => (await sql<{ estado: string }>('SELECT estado FROM cita WHERE id_cita = $1', [id]))[0].estado
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${id}`)

  await page.getByRole('button', { name: 'Marcar realizada' }).click()
  const confirmar = page.getByRole('dialog', { name: '¿Marcar como realizada?' })
  await expect(confirmar).toContainText('Es definitivo y se avisa al cliente')
  expect(await estado()).toBe('Confirmada')
  await confirmar.getByRole('button', { name: 'Volver' }).click()
  await expect(confirmar).toHaveCount(0)
  expect(await estado()).toBe('Confirmada')

  await page.getByRole('button', { name: 'Marcar realizada' }).click()
  await confirmar.getByRole('button', { name: 'Sí, marcar realizada' }).click()
  await expect(page.getByRole('dialog', { name: `Tratamiento de ${m.nombre}` })).toBeVisible()
  expect(await estado()).toBe('Realizada')
})
