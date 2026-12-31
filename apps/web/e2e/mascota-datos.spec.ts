import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// A2 en la ficha de la mascota: datos imposibles, datos raros y registros antiguos que ya estaban fuera de rango.

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/** Cliente con una mascota ya registrada y la sesión iniciada en el navegador. */
async function conMascota(page: Page, vieja?: { peso: number; nacimiento: string }) {
  const p = propietarioNuevo('ficha')
  const { token } = await clienteActivo(p)
  const nombre = nombreMascota()
  const id = await registrarMascota(token, nombre)
  if (vieja) await sql('UPDATE mascota SET peso_kg = $2, fecha_nacimiento = $3 WHERE id_mascota = $1', [id, vieja.peso, vieja.nacimiento])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  return { id, nombre }
}

const enBase = async (id: number) => (await sql<{ peso: string | null; nacimiento: string | null; color: string | null }>(
  'SELECT peso_kg::float8::text AS peso, fecha_nacimiento::text AS nacimiento, color FROM mascota WHERE id_mascota = $1', [id]))[0]

/** Cuenta las escrituras a /mascotas que salen del navegador: lo imposible se detiene antes de llegar a la API. */
function contarEnvios(page: Page) {
  const envios: string[] = []
  page.on('request', (r) => { if (/\/mascotas(\/\d+)?$/.test(r.url()) && ['POST', 'PATCH'].includes(r.method())) envios.push(r.postData() ?? '') })
  return envios
}

test('A2 · al registrar: el peso raro para la especie elegida avisa una vez y se guarda a la segunda', async ({ page }) => {
  await conMascota(page)
  const envios = contarEnvios(page)
  await page.goto('/cliente/mascotas/nueva')
  const nombre = nombreMascota()
  await page.getByLabel('Nombre').fill(nombre)
  await page.getByLabel('Especie').selectOption('Felino')
  const peso = page.getByLabel('Peso (kg)')
  const guardar = page.getByRole('button', { name: 'Registrar mascota' })

  await peso.fill('450')
  await guardar.click()
  await expect(peso).toHaveAccessibleDescription(/máximo 200 kg/)
  await expect(peso).toBeFocused()

  await peso.fill('20,5')
  await guardar.click()
  await expect(peso).toHaveAccessibleDescription(/20,5 kg es un peso poco común para un gato/)
  expect(envios).toHaveLength(0)

  await guardar.click()
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible()
  expect(envios).toHaveLength(1)
  const [m] = await sql<{ peso: number }>('SELECT peso_kg::float8 AS peso FROM mascota WHERE nombre = $1', [nombre])
  expect(m.peso).toBe(20.5)
})

test('A2 · la fecha de nacimiento no puede ser futura ni de hace más de 40 años', async ({ page }) => {
  const { id } = await conMascota(page)
  const envios = contarEnvios(page)
  await page.goto(`/cliente/mascotas/${id}/editar`)
  const nacimiento = page.getByLabel('Fecha de nacimiento')
  const guardar = page.getByRole('button', { name: 'Guardar cambios' })
  const limite = `${Number(hoy().slice(0, 4)) - 40}${hoy().slice(4)}`

  await nacimiento.fill(masDias(hoy(), 1))
  await guardar.click()
  await expect(nacimiento).toHaveAccessibleDescription(/no puede ser futura/)
  await expect(nacimiento).toBeFocused()
  await nacimiento.fill(masDias(limite, -1))
  await guardar.click()
  await expect(nacimiento).toHaveAccessibleDescription(/más de 40 años/)
  expect(envios).toHaveLength(0)

  // Los dos extremos válidos se guardan.
  for (const fecha of [limite, hoy()]) {
    await page.goto(`/cliente/mascotas/${id}/editar`)
    await nacimiento.fill(fecha)
    await guardar.click()
    await expect(page).toHaveURL(new RegExp(`/cliente/mascotas/${id}$`))
    expect((await enBase(id)).nacimiento).toBe(fecha)
  }
})

const VIEJA = { peso: 450, nacimiento: '2030-01-01' }

test('A2 · registro antiguo fuera de rango: se ve tal como está', async ({ page }) => {
  const { id } = await conMascota(page, VIEJA)
  await page.goto(`/cliente/mascotas/${id}`)
  const ficha = page.getByRole('region', { name: 'Ficha' })
  await expect(ficha).toContainText('1 ene 2030')
  await expect(page.locator('.pc-perfil-mascota__datos')).toContainText('450 kg') // el peso va en el encabezado, no en «Ficha»
  await page.goto(`/cliente/mascotas/${id}/editar`)
  await expect(page.getByLabel('Peso (kg)')).toHaveValue('450')
  await expect(page.getByLabel('Fecha de nacimiento')).toHaveValue('2030-01-01')
})

test('A2 · registro antiguo fuera de rango: se puede cambiar otro campo sin tocar el dato viejo', async ({ page }) => {
  const { id } = await conMascota(page, VIEJA)
  const envios = contarEnvios(page)
  await page.goto(`/cliente/mascotas/${id}/editar`)
  await page.getByLabel('Color').fill('Gris')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page).toHaveURL(new RegExp(`/cliente/mascotas/${id}$`))
  expect(await enBase(id)).toEqual({ peso: '450', nacimiento: '2030-01-01', color: 'Gris' })
  expect(envios).toHaveLength(1)
  expect(envios[0]).not.toMatch(/peso_kg|fecha_nacimiento/)
})

test('A2 · registro antiguo fuera de rango: se puede corregir, pero no por otro imposible', async ({ page }) => {
  const { id } = await conMascota(page, VIEJA)
  await page.goto(`/cliente/mascotas/${id}/editar`)
  const peso = page.getByLabel('Peso (kg)')
  const guardar = page.getByRole('button', { name: 'Guardar cambios' })
  await peso.fill('451')
  await guardar.click()
  await expect(peso).toHaveAccessibleDescription(/máximo 200 kg/)
  await peso.fill('4,5')
  await page.getByLabel('Fecha de nacimiento').fill('2022-03-10')
  await guardar.click()
  await expect(page).toHaveURL(new RegExp(`/cliente/mascotas/${id}$`))
  expect(await enBase(id)).toMatchObject({ peso: '4.5', nacimiento: '2022-03-10' })
})
