import { expect, test } from '@playwright/test'
import { fechaCorta } from '../src/lib/format'
import { clienteActivo, registrarMascota } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// A1: después de las 7:00 p. m. en Colombia ya es «mañana» en UTC. Un instante se muestra con el día de Bogotá;
// una fecha de calendario (10 caracteres) no se corre.

const instante = (fechaHora: string) => new Date(`${fechaHora}-05:00`).toISOString()

test('fechaCorta: un instante de la noche es el día de Colombia, no el de UTC', () => {
  expect(fechaCorta(instante('2026-12-30T19:30:00'))).toBe('30 dic 2026')
  expect(fechaCorta(instante('2026-12-30T23:59:00'))).toBe('30 dic 2026')
  expect(fechaCorta(instante('2026-12-31T00:00:00'))).toBe('31 dic 2026')
})

test('fechaCorta: una fecha de calendario no se corre', () => {
  expect(fechaCorta('2026-12-30')).toBe('30 dic 2026')
  expect(fechaCorta('2027-01-01')).toBe('1 ene 2027')
})

test('perfil: una cuenta creada de noche dice el día en que se creó', async ({ page }) => {
  const p = propietarioNuevo('noche')
  const { id_usuario } = await clienteActivo(p)
  await sql('UPDATE usuario SET fecha_registro = $2 WHERE id_usuario = $1', [id_usuario, instante('2026-12-30T19:30:00')])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/perfil')
  await expect(page.getByText(/miembro desde/)).toContainText('miembro desde 30 dic 2026')
})

test('admin: la excepción autorizada a las 11:59 p. m. conserva su día', async ({ page }) => {
  const p = propietarioNuevo('excepcion')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, nombreMascota())
  const [c] = await sql<{ id_cita: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado,
                       motivo_no_atendida, excepcion_devolucion, excepcion_en, excepcion_motivo)
     VALUES ($1, 1, 1, DATE '2026-12-30' - 30, '10:00', '10:40', 'Calle 1', 'No atendida', 'Cliente ausente', TRUE, $2, 'Autorizada por prueba')
     RETURNING id_cita`, [idMascota, instante('2026-12-30T23:59:00')])
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto(`/admin/citas/${c.id_cita}`)
  await expect(page.getByRole('region', { name: 'Visita no atendida' })).toContainText('Autorizada por prueba · 30 dic 2026')
})

test.describe('equipo en otra zona horaria', () => {
  test.use({ timezoneId: 'Europe/Madrid' })

  test('portada sin API: la copia guardada se fecha con el día de Colombia', async ({ page }) => {
    await page.addInitScript((actualizado_en) => {
      localStorage.setItem('petcare.catalogo.v1', JSON.stringify({
        servicios: [{ id_servicio: 1, nombre: 'Consulta general', descripcion: null, duracion_min: 40, precio_base: 60000, requiere_veterinario: true }],
        planes: [], actualizado_en,
      }))
    }, instante('2026-12-30T19:30:00'))
    await page.route('**/catalogo/publico', (r) => r.abort())
    await page.goto('/')
    await expect(page.getByText(/Datos guardados el/)).toContainText('30 de diciembre de 2026')
  })
})
