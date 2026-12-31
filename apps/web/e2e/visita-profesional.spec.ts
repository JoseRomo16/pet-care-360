import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { DEMO } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// La visita del profesional: las horas límite dicen el día (A5).

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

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
  await expect(atencion).toContainText(`No atendida: disponible desde el ${dia}, 9:15 a. m.`)
  await sql(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [id])
})
