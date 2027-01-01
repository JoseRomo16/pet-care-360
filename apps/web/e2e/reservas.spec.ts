import { expect, test, type Page } from '@playwright/test'
import { nombreFestivo } from '../../api/src/utils/festivos.js'
import { elegirDia } from './support/calendario'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// QA PR B: solo Pasto, reservas con 2 h de anticipación, formato de celular y documento, y datos de contacto visibles.
// El reloj de la API no se puede congelar desde el navegador, así que estas pruebas comprueban reglas que valen a cualquier hora
// del día (calculan lo esperado con la hora actual de Colombia) y las de horarios exactos viven en las pruebas de la API.

const ANTICIPACION_MIN = 120 // CITA_ANTELACION_MIN por defecto
const ULTIMO_INICIO_CONSULTA = 17 * 60 // jornada hasta las 18:00 y la consulta dura 40 min → último inicio 17:00

/** Minutos desde la medianoche en Colombia, ahora. */
function minutosEnColombia(): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number)
  return h * 60 + m
}

/** «4:00 p. m.» → 960. */
function aMinutos(etiqueta: string): number {
  const m = /^(\d{1,2}):(\d{2})\s([ap])\.\sm\./.exec(etiqueta)
  if (!m) throw new Error(`Hora ilegible: ${etiqueta}`)
  return (Number(m[1]) % 12 + (m[3] === 'p' ? 12 : 0)) * 60 + Number(m[2])
}

async function elegirMascotaYServicio(page: Page, mascota: string, servicio: string) {
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
}

test('registro: el celular y el documento se validan con su formato y se guardan normalizados; la ciudad no es texto libre', async ({ page }) => {
  const p = propietarioNuevo('formato')
  await page.goto('/registro')
  await page.getByLabel('Nombres').fill(p.nombres)
  await page.getByLabel('Apellidos').fill(p.apellidos)
  await page.getByLabel('Correo electrónico').fill(p.correo)
  await page.getByRole('textbox', { name: 'Dirección' }).fill(p.direccion)
  await page.getByLabel('Contraseña', { exact: true }).fill(p.contrasena)
  await page.getByRole('checkbox', { name: /Declaro ser mayor de 18 años/ }).check()
  await page.getByRole('checkbox', { name: /Acepto los Términos y Condiciones/ }).check()
  await page.getByRole('checkbox', { name: /Autorizo el tratamiento de mis datos personales/ }).check()

  await test.step('con una sola ciudad no hay campo de texto: se informa «Atendemos en Pasto»', async () => {
    await expect(page.getByTestId('ciudad-unica')).toHaveText('Atendemos en Pasto.')
    await expect(page.getByRole('textbox', { name: 'Ciudad' })).toHaveCount(0)
    await expect(page.getByRole('combobox', { name: 'Ciudad' })).toHaveCount(0)
  })

  await test.step('un celular y una cédula mal escritos se rechazan con el formato esperado', async () => {
    await page.getByLabel('Número de documento').fill('12ab')
    await page.getByLabel('Celular').fill('200 123 4567')
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByLabel('Celular')).toHaveAccessibleDescription(/10 dígitos que empiece por 3/)
    await expect(page.getByLabel('Número de documento')).toHaveAccessibleDescription(/entre 6 y 10 dígitos/)
    await expect(page).toHaveURL(/\/registro$/)
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toHaveCount(0)
  })

  await test.step('la cédula de extranjería pide otro formato (letras y números, 5 a 20)', async () => {
    await page.getByLabel('Tipo de documento').selectOption('CE')
    await page.getByLabel('Número de documento').fill('1.2')
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByLabel('Número de documento')).toHaveAccessibleDescription(/entre 5 y 20 letras o números/)
  })

  await test.step('con +57 y separadores se acepta y se guarda con los 10 dígitos; el documento, solo dígitos', async () => {
    await page.getByLabel('Tipo de documento').selectOption('CC')
    const d = p.documento
    await page.getByLabel('Número de documento').fill(`${d.slice(0, -9)}.${d.slice(-9, -6)}.${d.slice(-6, -3)}.${d.slice(-3)}`)
    await page.getByLabel('Celular').fill(`+57 ${p.celular.slice(0, 3)} ${p.celular.slice(3, 6)}-${p.celular.slice(6)}`)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
    const [u] = await sql<{ telefono: string; numero_documento: string; ciudad: string }>(
      'SELECT telefono, numero_documento, ciudad FROM usuario WHERE correo = $1', [p.correo])
    expect(u).toEqual({ telefono: p.celular, numero_documento: p.documento, ciudad: 'Pasto' })
  })
})

test('Agendar: quien tiene la ciudad fuera de Pasto lo sabe al programar (no al entrar) y no puede confirmar hasta elegir Pasto', async ({ page }) => {
  const p = { ...propietarioNuevo('otraciudad'), ciudad: 'Bogotá' }
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)

  await test.step('puede entrar y ver su inicio sin ningún aviso de cobertura', async () => {
    await iniciarSesion(page, p.correo, p.contrasena)
    await expect(page).toHaveURL(/\/cliente$/)
    await expect(page.getByText(/solo atendemos en/)).toHaveCount(0)
  })

  await test.step('al programar, el aviso aparece con la ciudad de su perfil y se puede corregir eligiendo Pasto', async () => {
    await elegirMascotaYServicio(page, mascota, 'Consulta general')
    const aviso = page.getByText('Por ahora solo atendemos en Pasto.')
    await expect(aviso).toBeVisible()
    await expect(page.getByText(/Tu perfil dice «Bogotá»/)).toBeVisible()
    const horas = await elegirDia(page, { desde: 3 })
    await horas.first().click()
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible()
    const continuar = page.getByRole('button', { name: /^Continuar al pago/ })
    await expect(continuar).toBeDisabled()
    await page.getByLabel('Ciudad de la visita').selectOption('Pasto')
    await expect(aviso).toHaveCount(0)
    await expect(continuar).toBeEnabled()
  })
})

test('Perfil: una ciudad antigua escrita a mano se conserva al editar otros datos y la cuenta sigue entrando', async ({ page }) => {
  const p = { ...propietarioNuevo('perfil'), ciudad: 'Bogotá' }
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/perfil')
  await expect(page.getByLabel('Ciudad')).toHaveValue('Bogotá')
  await expect(page.getByRole('option', { name: 'Bogotá (por ahora sin cobertura)' })).toBeAttached()
  await page.getByRole('textbox', { name: 'Dirección' }).fill('Carrera 9 # 10-11')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText(/Perfil actualizado|Cambios guardados/).first()).toBeVisible()
  const [u] = await sql<{ ciudad: string; direccion: string }>('SELECT ciudad, direccion FROM usuario WHERE correo = $1', [p.correo])
  expect(u).toEqual({ ciudad: 'Bogotá', direccion: 'Carrera 9 # 10-11' })
})

test('Agendar propone el primer día en que cabe una visita con 2 h de anticipación y no ofrece horas más cercanas', async ({ page }) => {
  const p = propietarioNuevo('anticipa')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  const antes = minutosEnColombia()
  await elegirMascotaYServicio(page, mascota, 'Consulta general')
  const elegido = page.getByRole('group', { name: 'Día de la cita' }).locator('[aria-pressed="true"]')
  await expect(elegido).toHaveCount(1)
  const despues = minutosEnColombia()
  const hoyCabe = (m: number) => m + ANTICIPACION_MIN <= ULTIMO_INICIO_CONSULTA
  // Cerca del límite de las 3:00 p. m. el resultado depende de qué lado del minuto cayó la carga: no se afirma nada.
  if (hoyCabe(antes) === hoyCabe(despues)) {
    // El primero con atención: un festivo no se propone.
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
    const masDias = (n: number) => new Date(Date.parse(`${hoy}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
    let n = hoyCabe(antes) ? 0 : 1
    while (nombreFestivo(masDias(n))) n += 1
    const completa = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${masDias(n)}T00:00:00Z`))
    await expect(elegido).toHaveAccessibleName(n === 0 ? /^Hoy \d+ \S+, hoy$/ : n === 1 ? /, mañana$/ : new RegExp(`, ${completa}$`))
  }

  await test.step('ninguna hora de hoy es anterior a ahora + 2 h (ni siquiera tachada)', async () => {
    await page.getByRole('group', { name: 'Día de la cita' }).getByRole('button', { name: /, hoy$/ }).click()
    // Mientras llega «hoy» siguen a la vista las horas del día anterior: se espera a las nuevas antes de leer.
    await expect(page.locator('[aria-label="Hora de inicio"][aria-busy="true"]')).toHaveCount(0)
    const horas = page.getByRole('group', { name: 'Hora de inicio' }).getByRole('button')
    if (await horas.first().waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)) {
      const etiquetas = (await horas.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''))).map((e) => e.replace(/, ocupado$/, ''))
      for (const e of etiquetas) expect(aMinutos(e)).toBeGreaterThanOrEqual(antes + ANTICIPACION_MIN)
    } else {
      // Sin horas: o ya no cabe una visita hoy, o hoy es festivo. En ambos casos el aviso lo explica.
      await expect(page.locator('.pc-alerta--aviso')).toBeVisible()
    }
  })
})

test('Reprogramar abre en el día en que ya está la cita (aunque sea de las próximas semanas)', async ({ page }) => {
  const p = propietarioNuevo('reprograma')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)

  // Un día lejano (más de 14 días): el primero con hueco real a partir del 24.º atendible.
  const { idCita, fecha } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(24), hora_inicio: '10:00' })

  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto(`/cliente/citas/${idCita}`)
  await page.getByRole('button', { name: 'Reprogramar' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Reprogramar cita' })
  await expect(dialogo).toBeVisible()
  const etiqueta = await page.evaluate((f) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${f}T00:00:00Z`)), fecha)
  const dias = dialogo.getByRole('group', { name: 'Día de la cita' })
  await expect(dias.locator('[aria-pressed="true"]')).toHaveAccessibleName(new RegExp(`, ${etiqueta}$`))
  await expect(dias.getByRole('button', { name: /, hoy$/ })).toHaveAttribute('aria-pressed', 'false')
  // Y ya hay horas para elegir ese día (se ofrece al menos la de la propia cita, que no se ocupa a sí misma).
  await expect(dialogo.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])').first()).toBeVisible()
})

test('Términos y Política: nombran Pasto y el correo de soporte, avisan de los datos pendientes y no muestran notas internas', async ({ page }) => {
  for (const ruta of ['/terminos', '/privacidad']) {
    await page.goto(ruta)
    await expect(page.getByTestId('legal-pendientes')).toContainText(/faltan por completar/)
    await expect(page.getByText('POR COMPLETAR').first()).toBeVisible()
    await expect(page.getByText(/abogado/i)).toHaveCount(0)
    await expect(page.getByText(/Bogot[aá]|cualquier ciudad/i)).toHaveCount(0)
  }
  await page.goto('/terminos')
  await expect(page.getByText('Pasto, Nariño').first()).toBeVisible()
  await expect(page.getByText(/2 horas/).first()).toBeVisible()
  await page.goto('/privacidad')
  await expect(page.getByText('petcare360.soporte@gmail.com').first()).toBeVisible()
})

test('portada: «Atendemos en Pasto» en la reserva y el correo de contacto en el pie', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Reservar', exact: true }).first().click()
  await expect(page.getByTestId('reserva-cobertura')).toHaveText('Atendemos en Pasto.')
  await expect(page.locator('footer a[href="mailto:petcare360.soporte@gmail.com"]')).toBeVisible()
})
