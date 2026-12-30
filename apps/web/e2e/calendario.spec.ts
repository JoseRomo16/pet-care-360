import { expect, test } from '@playwright/test'
import { nombreFestivo } from '../../api/src/utils/festivos.js'
import { clienteActivo, registrarMascota } from './support/api'
import { elegirDia } from './support/calendario'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

/**
 * El selector de día de las E2E, probado en la interfaz real con CADA día de un año como «hoy» (festivos y cambio de año
 * incluidos). La disponibilidad se simula: festivos sin horas y, además, días llenos, para obligar a buscar hacia delante y
 * hacia atrás. Tarda varios minutos, así que solo corre con `E2E_ANUAL=1` (a mano y en la pasada semanal del CI).
 */
const sumarDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const HORAS = ['08:00', '09:00', '10:00', '11:00']
/** Un día de cada tres está lleno, además de los festivos. */
const lleno = (fecha: string) => (Date.parse(`${fecha}T00:00:00Z`) / 86_400_000) % 3 === 0

const TRAMOS = 4
const PRIMER_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())

for (let tramo = 0; tramo < TRAMOS; tramo += 1) {
  test(`cada día del año como «hoy»: tramo ${tramo + 1} de ${TRAMOS}`, async ({ page }) => {
    test.skip(process.env.E2E_ANUAL !== '1', 'Solo con E2E_ANUAL=1')
    test.setTimeout(45 * 60_000)
    const p = propietarioNuevo('anual')
    const mascota = nombreMascota()
    const { token } = await clienteActivo(p)
    await registrarMascota(token, mascota)
    await page.route('**/citas/disponibilidad*', async (ruta) => {
      const fecha = new URL(ruta.request().url()).searchParams.get('fecha')!
      const festivo = nombreFestivo(fecha)
      await ruta.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          duracion_min: 40,
          motivo_sin_horarios: festivo ? `Festivo: ${festivo}` : null,
          horarios: festivo ? [] : HORAS.map((h) => ({ hora_inicio: h, hora_fin: h.replace(':00', ':40'), disponible: !lleno(fecha), id_personal: 1 })),
        },
      })
    })
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page).toHaveURL(/\/cliente$/)

    for (let n = tramo; n < 366; n += TRAMOS) {
      const hoy = sumarDias(PRIMER_DIA, n)
      await test.step(`hoy = ${hoy}`, async () => {
        await page.clock.setFixedTime(new Date(`${hoy}T12:00:00-05:00`))
        await page.goto('/cliente/agendar')
        await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
        await page.getByRole('button', { name: /^Consulta general/ }).click()
        const elegido = page.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"]')
        // Las posiciones que usan las pruebas (la 13 es la última de la tira).
        for (const desde of [2, 9, 13]) await expect((await elegirDia(page, { desde, minimo: 3 })).first()).toBeEnabled()
        // Como al reprogramar: otro día distinto del que está elegido.
        const antes = await elegido.getAttribute('aria-label')
        await elegirDia(page, { desde: 3, excluirActual: true })
        await expect(elegido).not.toHaveAttribute('aria-label', antes!)
      })
    }
  })
}
