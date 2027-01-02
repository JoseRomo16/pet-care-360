import { crc32, deflateSync } from 'node:zlib'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { API_URL, DEMO, WEB_URL } from './support/entorno'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { cerrarSesion, iniciarSesion } from './support/sesion'

// Turno 5: atención por pasos y fórmula veterinaria (H2), con pantalla completa y borrador en el celular (B4).

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/** PNG gris liso: sirve como imagen de firma ficticia. */
function png(ancho = 300, alto = 100): Buffer {
  const trozo = (tipo: string, datos: Buffer) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos])
    const largo = Buffer.alloc(4)
    const suma = Buffer.alloc(4)
    largo.writeUInt32BE(datos.length)
    suma.writeUInt32BE(crc32(cuerpo) >>> 0)
    return Buffer.concat([largo, cuerpo, suma])
  }
  const cabecera = Buffer.alloc(13)
  cabecera.writeUInt32BE(ancho, 0)
  cabecera.writeUInt32BE(alto, 4)
  cabecera.set([8, 2, 0, 0, 0], 8)
  const filas = Buffer.alloc((ancho * 3 + 1) * alto, 60)
  for (let y = 0; y < alto; y++) filas[y * (ancho * 3 + 1)] = 0
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), trozo('IHDR', cabecera), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))])
}

const ponerFirma = () => sql(
  `INSERT INTO personal_firma (id_personal, imagen, tipo) VALUES (1, $1, 'image/png')
   ON CONFLICT (id_personal) DO UPDATE SET imagen = EXCLUDED.imagen`, [png()])

/** Mascota nueva con una visita de Carlos: realizada hace tres días o confirmada para ahora (`minutos` > 0: aún no empieza). */
async function visita(estado: 'Realizada' | 'Confirmada', minutos = -10) {
  const mascota = nombreMascota()
  const dueno = propietarioNuevo('formula')
  const { token } = await clienteActivo(dueno)
  const idMascota = await registrarMascota(token, mascota)
  const id = await citaConfirmadaEn(idMascota, 'Calle 1', estado === 'Confirmada'
    ? { minutos }
    : { fecha: masDias(hoyBogota(), -3), hora: '09:00' })
  if (estado === 'Realizada') await sql(`UPDATE cita SET estado = 'Realizada' WHERE id_cita = $1`, [id])
  return { id, idMascota, mascota, dueno }
}

async function entrarComoVeterinario(page: Page) {
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
}

const paso = (dialogo: Locator, nombre: string) =>
  dialogo.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: nombre }).click()

async function llenarMedicamento(dialogo: Locator) {
  await paso(dialogo, 'Fórmula')
  await dialogo.getByRole('button', { name: 'Agregar medicamento' }).click()
  await dialogo.getByLabel('Nombre genérico').fill('Medicamento de prueba')
  await dialogo.getByLabel('Forma').fill('Tableta')
  await dialogo.getByLabel('Vía').fill('Oral')
  await dialogo.getByLabel('Cantidad', { exact: true }).fill('1')
  await dialogo.getByLabel('Unidad').fill('caja de 20 tabletas')
  await dialogo.getByLabel('Dosis').fill('1 tableta')
  await dialogo.getByLabel('Frecuencia').fill('Cada 12 horas')
  await dialogo.getByLabel('Días', { exact: true }).fill('5')
}

async function emitir(page: Page, dialogo: Locator) {
  await dialogo.getByRole('button', { name: 'Revisar y emitir' }).click()
  await dialogo.getByRole('checkbox', { name: /Revisé las alergias/ }).check()
  await dialogo.getByRole('checkbox', { name: /control especial/ }).check()
  await dialogo.getByRole('button', { name: 'Emitir fórmula' }).click()
  await page.getByRole('dialog', { name: '¿Emitir la fórmula?' }).getByRole('button', { name: 'Sí, emitir' }).click()
  await expect(page.getByText(/Fórmula F-\d{4}-\d{6} emitida/).first()).toBeVisible()
}

// Comparten la firma de Carlos (una prueba la quita un momento): van en orden, en un solo trabajador.
test.describe.configure({ mode: 'default' })
test.beforeAll(ponerFirma)

test('el veterinario sube su firma desde el perfil', async ({ page }) => {
  await entrarComoVeterinario(page)
  await page.goto('/personal/perfil')
  const seccion = page.getByRole('region', { name: 'Tu firma' })
  await seccion.getByLabel('Imagen de tu firma').setInputFiles({ name: 'firma.png', mimeType: 'image/png', buffer: png(320, 110) })
  await expect(page.getByText('Firma guardada', { exact: true }).first()).toBeVisible()
  await expect(seccion.getByRole('img', { name: 'Tu firma guardada' })).toBeVisible()
})

test('atención por pasos: borrador, emisión, descarga y anulación', async ({ page }) => {
  const v = await visita('Realizada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  const dialogo = page.getByRole('dialog', { name: `Tratamiento de ${v.mascota}` })
  await expect(dialogo.getByRole('note', { name: `Salud de ${v.mascota}` }).first()).toBeVisible()

  await paso(dialogo, 'Valoración')
  await dialogo.getByLabel('Peso (kg)').fill('12.5')
  await dialogo.getByLabel('Diagnóstico o impresión').fill('Gastritis leve.')
  await paso(dialogo, 'Tratamiento')
  await dialogo.getByLabel('Descripción').fill('Valoración completa.')
  await llenarMedicamento(dialogo)

  // Se cierra por error: el borrador se conserva (B4).
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  await expect(dialogo.getByText('Recuperamos tu borrador')).toBeVisible()
  await paso(dialogo, 'Fórmula')
  await expect(dialogo.getByLabel('Nombre genérico')).toHaveValue('Medicamento de prueba')

  await paso(dialogo, 'Exámenes')
  await dialogo.getByRole('button', { name: 'Agregar examen' }).click()
  await dialogo.getByLabel('Examen', { exact: true }).fill('Cuadro hemático')
  await emitir(page, dialogo)
  expect(await sql('SELECT 1 FROM tratamiento WHERE id_cita = $1', [v.id])).toHaveLength(1)
  expect(await sql('SELECT 1 FROM formula WHERE id_cita = $1', [v.id])).toHaveLength(1)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('petcare360.borrador.')))).toEqual([])

  const formula = page.getByRole('region', { name: 'Fórmula', exact: true })
  const [descarga] = await Promise.all([page.waitForEvent('download'), formula.getByRole('button', { name: /Descargar PDF/ }).click()])
  expect(descarga.suggestedFilename()).toMatch(/^formula-F-\d{4}-\d{6}\.pdf$/)
  expect((await readFile(await descarga.path())).subarray(0, 5).toString()).toBe('%PDF-')

  await formula.getByRole('button', { name: /^Anular/ }).click()
  const anular = page.getByRole('dialog', { name: 'Anular la fórmula' })
  await anular.getByLabel('Motivo').fill('Se cambia el tratamiento')
  await anular.getByRole('button', { name: 'Anular fórmula' }).click()
  await expect(formula.getByText('Anulada', { exact: true })).toBeVisible()
  await expect(formula).toContainText('Se cambia el tratamiento')
})

test('el dueño ve el medicamento y descarga la fórmula; la administración solo ve el resumen', async ({ page }) => {
  const v = await visita('Confirmada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('dialog', { name: 'Más opciones' }).getByRole('button', { name: 'Formular' }).click()
  const dialogo = page.getByRole('dialog', { name: `Fórmula para ${v.mascota}` })
  await paso(dialogo, 'Valoración')
  await dialogo.getByLabel('Motivo por el que no se pesó').fill('No se dejó pesar')
  await llenarMedicamento(dialogo)
  await emitir(page, dialogo)
  await cerrarSesion(page)

  await iniciarSesion(page, v.dueno.correo, v.dueno.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible()
  await page.goto(`/cliente/citas/${v.id}`)
  const formula = page.getByRole('region', { name: 'Fórmula', exact: true })
  await expect(formula.getByRole('button', { name: /Descargar PDF/ })).toBeVisible()
  await expect(formula.getByRole('button', { name: /^Anular/ })).toHaveCount(0)
  await page.goto(`/cliente/mascotas/${v.idMascota}`)
  await expect(page.getByText('Medicamento de prueba').first()).toBeVisible()
  await cerrarSesion(page)

  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin/)
  await page.goto(`/admin/citas/${v.id}`)
  await expect(formula).toContainText(/F-\d{4}-\d{6}/)
  await expect(formula).not.toContainText('Medicamento de prueba')
  await expect(formula.getByRole('button')).toHaveCount(0)
})

test('B4 · en el celular la atención ocupa la pantalla y «Guardar» siempre está a la vista', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const v = await visita('Realizada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  const dialogo = page.getByRole('dialog', { name: `Tratamiento de ${v.mascota}` })
  await expect(dialogo).toBeVisible()
  await expect.poll(async () => {
    const c = await dialogo.boundingBox()
    return c && [Math.round(c.x), Math.round(c.y), Math.round(c.width), Math.round(c.height)]
  }).toEqual([0, 0, 360, 640])
  for (const nombre of ['Antes', 'Valoración', 'Tratamiento', 'Recomendaciones']) {
    await paso(dialogo, nombre)
    const guardar = dialogo.getByRole('button', { name: 'Guardar tratamiento' })
    await expect(guardar).toBeInViewport({ ratio: 1 })
    expect((await guardar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  // El paso actual queda a la vista aunque se salte a uno del final, y un medicamento vacío no deja comas sueltas.
  await paso(dialogo, 'Fórmula')
  await dialogo.getByRole('button', { name: 'Agregar medicamento' }).click()
  await dialogo.getByRole('button', { name: 'Revisar y emitir' }).click()
  await expect(dialogo.getByRole('button', { name: 'Revisar', exact: false }).and(dialogo.locator('[aria-current="step"]'))).toBeInViewport({ ratio: 1 })
  await expect(dialogo.getByRole('definition').filter({ hasText: 'Sin nombre' })).not.toContainText(', ,')
})

async function formular(page: Page, mascota: string) {
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('dialog', { name: 'Más opciones' }).getByRole('button', { name: 'Formular' }).click()
  return page.getByRole('dialog', { name: `Fórmula para ${mascota}` })
}

test('al «Formular» no se piden datos que no se guardan, y sin medicamentos el aviso sale en «Fórmula»', async ({ page }) => {
  const v = await visita('Confirmada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  const dialogo = await formular(page, v.mascota)
  await paso(dialogo, 'Valoración')
  await expect(dialogo.getByLabel('Peso (kg)')).toBeVisible()
  for (const campo of ['Motivo de la consulta', 'Temperatura (°C)', 'Hallazgos']) await expect(dialogo.getByLabel(campo)).toHaveCount(0)
  await paso(dialogo, 'Revisar')
  await dialogo.getByRole('button', { name: 'Emitir fórmula' }).click()
  await expect(dialogo.getByText('Agrega al menos un medicamento.')).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Agregar medicamento' })).toBeVisible()
  // Lo que se agrega recibe el foco: con teclado no queda detrás del pie.
  await dialogo.getByRole('button', { name: 'Agregar medicamento' }).press('Enter')
  await expect(dialogo.getByLabel('Nombre genérico')).toBeFocused()
  await dialogo.getByRole('button', { name: 'Agregar otra etapa' }).press('Enter')
  await expect(dialogo.getByRole('group', { name: 'Etapa 2 del medicamento 1' }).getByLabel('Dosis')).toBeFocused()
  await paso(dialogo, 'Exámenes')
  await dialogo.getByRole('button', { name: 'Agregar examen' }).press('Enter')
  await expect(dialogo.getByLabel('Examen', { exact: true })).toBeFocused()
})

test('sin firma se guarda el tratamiento y los medicamentos quedan en el borrador', async ({ page }) => {
  const v = await visita('Realizada')
  // La firma de Carlos no se borra de la base (otras pruebas emiten a la vez): se simula en lo que recibe la pantalla.
  const atencion = `**/citas/${v.id}/atencion`
  await page.route(atencion, async (ruta) => {
    const r = await ruta.fetch()
    await ruta.fulfill({ response: r, json: { ...(await r.json()), tiene_firma: false } })
  })
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  const dialogo = page.getByRole('dialog', { name: `Tratamiento de ${v.mascota}` })
  await paso(dialogo, 'Tratamiento')
  await dialogo.getByLabel('Descripción').fill('Valoración completa.')
  await llenarMedicamento(dialogo)
  await paso(dialogo, 'Revisar')
  await expect(dialogo.getByRole('link', { name: 'Cárgala en tu perfil' })).toHaveAttribute('href', '/personal/perfil')
  await dialogo.getByRole('button', { name: 'Guardar tratamiento' }).click()
  await expect(dialogo).toBeHidden()
  expect(await sql('SELECT 1 FROM tratamiento WHERE id_cita = $1', [v.id])).toHaveLength(1)
  // Se espera a la respuesta simulada que vaya en camino: quitar la ruta a medias la da por atendida dos veces.
  await page.unrouteAll({ behavior: 'wait' })
  await page.reload()
  await page.getByRole('button', { name: 'Formular' }).click()
  const otra = page.getByRole('dialog', { name: `Fórmula para ${v.mascota}` })
  await paso(otra, 'Fórmula')
  await expect(otra.getByLabel('Nombre genérico')).toHaveValue('Medicamento de prueba')
})

test('si se pierde la respuesta y se anula, volver a emitir no presenta la anulada como nueva', async ({ page }) => {
  const v = await visita('Confirmada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  let dialogo = await formular(page, v.mascota)
  await paso(dialogo, 'Valoración')
  await dialogo.getByLabel('Peso (kg)').fill('12.5')
  await llenarMedicamento(dialogo)
  await page.route('**/citas/*/formula', async (ruta) => { await ruta.fetch(); await ruta.abort() }, { times: 1 })
  const confirmar = async () => {
    await dialogo.getByRole('button', { name: 'Revisar y emitir' }).click()
    await dialogo.getByRole('checkbox', { name: /Revisé las alergias/ }).check()
    await dialogo.getByRole('checkbox', { name: /control especial/ }).check()
    await dialogo.getByRole('button', { name: 'Emitir fórmula' }).click()
    await page.getByRole('dialog', { name: '¿Emitir la fórmula?' }).getByRole('button', { name: 'Sí, emitir' }).click()
  }
  await confirmar()
  await expect(dialogo.getByText(/No se pudo guardar/)).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click()

  const formula = page.getByRole('region', { name: 'Fórmula', exact: true })
  await formula.getByRole('button', { name: /^Anular/ }).click()
  const anular = page.getByRole('dialog', { name: 'Anular la fórmula' })
  await anular.getByLabel('Motivo').fill('Se corrige la dosis')
  await anular.getByRole('button', { name: 'Anular fórmula' }).click()
  await expect(formula.getByText('Anulada', { exact: true })).toBeVisible()

  dialogo = await formular(page, v.mascota)
  await confirmar()
  await expect(dialogo.getByText(/Ese envío ya se usó/)).toBeVisible()
  await dialogo.getByRole('button', { name: 'Emitir fórmula' }).click()
  await page.getByRole('dialog', { name: '¿Emitir la fórmula?' }).getByRole('button', { name: 'Sí, emitir' }).click()
  await expect(page.getByText(/Fórmula F-\d{4}-\d{6} emitida/).first()).toBeVisible()
  expect(await sql('SELECT 1 FROM formula WHERE id_cita = $1 AND anulada_en IS NULL', [v.id])).toHaveLength(1)
})

test('un borrador vencido se borra al abrir la app, sin volver a esa visita', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem('petcare360.borrador.99.1', JSON.stringify({ en: Date.now() - 49 * 3600e3, datos: {} }))
    localStorage.setItem('petcare360.borrador.99.2', JSON.stringify({ en: Date.now(), datos: {} }))
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('petcare360.borrador.'))))
    .toEqual(['petcare360.borrador.99.2'])
})

// ── Consistencia (correcciones del turno 5) ──────────────────────────────────────────────────────────────────────────

const FICHA = 'Alergia ficticia al polen'

async function api<T>(ruta: string, token: string | null, body: unknown): Promise<T> {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${ruta} → ${r.status} ${await r.text()}`)
  return await r.json() as T
}

async function emitirPorApi(idCita: number) {
  const { token } = await api<{ token: string }>('/auth/login', null, { correo: DEMO.veterinario.correo, contrasena: DEMO.veterinario.contrasena })
  await api(`/citas/${idCita}/formula`, token, {
    clave: randomUUID(), alergias_revisadas: true, sin_control_especial: true, peso_kg: 10,
    medicamentos: [{
      nombre: 'Medicamento de prueba', forma: 'Tableta', via: 'Oral', cantidad: { valor: 1, unidad: 'caja' },
      etapas: [{ dosis: '1 tableta', frecuencia: 'Cada 12 horas', duracion: { tipo: 'dias', dias: 5 } }],
    }],
  })
}

const dato = (donde: Locator, etiqueta: string) => donde.locator(`xpath=.//dt[text()="${etiqueta}"]/following-sibling::dd[1]`)

test('consistencia · lo escrito en la ficha nunca se presenta como «Ninguna registrada»', async ({ page }) => {
  const v = await visita('Realizada')
  await sql('UPDATE mascota SET condiciones_medicas = $2 WHERE id_mascota = $1', [v.idMascota, FICHA])
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await expect(dato(page.getByRole('region', { name: 'Antes de atender' }), 'Alergias')).toContainText(FICHA)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  const dialogo = page.getByRole('dialog', { name: `Tratamiento de ${v.mascota}` })
  await expect(dato(dialogo, 'Alergias registradas')).toContainText(FICHA)
  await expect(dato(dialogo, 'Alergias registradas')).not.toContainText(/ninguna/i)
  await paso(dialogo, 'Fórmula')
  await expect(dialogo.getByText('Alergias:').locator('..')).not.toContainText(/ninguna/i)
  await paso(dialogo, 'Revisar')
  await expect(dato(dialogo, 'Alergias')).toContainText(FICHA)
  await expect(dato(dialogo, 'Alergias')).not.toContainText(/ninguna/i)
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await cerrarSesion(page)

  await iniciarSesion(page, v.dueno.correo, v.dueno.contrasena)
  await expect(page).toHaveURL(/\/cliente/)
  await page.goto(`/cliente/mascotas/${v.idMascota}`)
  await expect(dato(page.locator('.pc-perfil-mascota__datos'), 'Alergias')).toContainText(FICHA)
})

test('consistencia · con una fórmula vigente la administración no cancela y se le dice por qué', async ({ page }) => {
  const v = await visita('Confirmada')
  await emitirPorApi(v.id)
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin/)
  await page.goto(`/admin/citas/${v.id}`)
  await page.getByRole('button', { name: 'Cancelar cita' }).click()
  const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta cita?' })
  await dialogo.getByLabel('Motivo de la cancelación').fill('Motivo de prueba')
  await dialogo.getByRole('button', { name: 'Cancelar cita' }).click()
  await expect(dialogo.getByRole('alert')).toContainText(/anular/i)
  expect((await sql('SELECT estado FROM cita WHERE id_cita = $1', [v.id]))[0].estado).toBe('Confirmada')
})

test('consistencia · emitir y anular se ven al momento, sin esperar la recarga', async ({ page }) => {
  const v = await visita('Confirmada')
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  const dialogo = await formular(page, v.mascota)
  await paso(dialogo, 'Valoración')
  await dialogo.getByLabel('Motivo por el que no se pesó').fill('No se dejó pesar')
  await llenarMedicamento(dialogo)
  // Desde aquí las recargas no responden nunca: lo que se vea sale de la respuesta del envío.
  await page.route(/\/api\/v1\/(mascotas\/\d+\/formulas|citas\/\d+\/atencion)$/, (ruta) => (ruta.request().method() === 'GET' ? undefined : ruta.continue()))
  await emitir(page, dialogo)
  const seccion = page.getByRole('region', { name: 'Fórmula', exact: true })
  await expect(seccion).toContainText(/F-\d{4}-\d{6}/)
  await expect(seccion.getByText('Vigente', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Más opciones' }).click()
  const opciones = page.getByRole('dialog', { name: 'Más opciones' })
  await expect(opciones.getByRole('button', { name: 'Formular' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await seccion.getByRole('button', { name: /^Anular/ }).click()
  const anular = page.getByRole('dialog', { name: 'Anular la fórmula' })
  await anular.getByLabel('Motivo').fill('Se cambia el tratamiento')
  await anular.getByRole('button', { name: 'Anular fórmula' }).click()
  await expect(seccion.getByText('Anulada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await expect(opciones.getByRole('button', { name: 'Formular' })).toBeVisible()
})

test('consistencia · al formular, el peso de la visita ya viene escrito', async ({ page }) => {
  const v = await visita('Realizada')
  await sql(`INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, peso_kg) VALUES ($1, 'Consulta', 'Valoración.', 8.4)`, [v.id])
  await entrarComoVeterinario(page)
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'Formular' }).click()
  const dialogo = page.getByRole('dialog', { name: `Fórmula para ${v.mascota}` })
  await paso(dialogo, 'Valoración')
  await expect(dialogo.getByLabel('Peso (kg)')).toHaveValue('8.4')
})

test('consistencia · en escritorio los pasos caben sin barra de desplazamiento', async ({ page }) => {
  const v = await visita('Confirmada')
  const completa = await visita('Realizada')
  await entrarComoVeterinario(page)
  const sinBarra = async (dialogo: Locator, pasos: number) => {
    const lista = dialogo.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('list')
    await expect(lista.getByRole('button')).toHaveCount(pasos)
    expect(await lista.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  }
  await page.goto(`/personal/citas/${v.id}`)
  await sinBarra(await formular(page, v.mascota), 6)
  await page.goto(`/personal/citas/${completa.id}`)
  await page.getByRole('button', { name: 'Registrar tratamiento' }).click()
  await sinBarra(page.getByRole('dialog', { name: `Tratamiento de ${completa.mascota}` }), 7)
})

test('consistencia · el perfil del estilista no pide la firma', async ({ page }) => {
  const pedidas: string[] = []
  page.on('request', (r) => { if (r.url().includes('/formulas/mi-firma')) pedidas.push(r.method()) })
  await iniciarSesion(page, DEMO.estilista.correo, DEMO.estilista.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await page.goto('/personal/perfil')
  await expect(page.getByText('Estilista', { exact: true }).first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(pedidas).toEqual([])
})

test('consistencia · «No puedo atenderla» con fórmula vigente manda anularla primero', async ({ page }) => {
  const v = await visita('Confirmada', 30)
  await emitirPorApi(v.id)
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await page.goto(`/personal/citas/${v.id}`)
  await page.getByRole('button', { name: 'No puedo atenderla' }).click()
  const dialogo = page.getByRole('dialog', { name: 'No puedo atender esta visita' })
  await expect(dialogo.getByText(/Primero anula la fórmula F-\d{4}-\d{6}/)).toBeVisible()
  await dialogo.getByLabel(/Por qué no puedes/).fill('Se me cruzó una urgencia')
  await dialogo.getByRole('button', { name: 'Avisar a la administración' }).click()
  await expect(page.getByText(/no puede reasignarla hasta que anules la fórmula F-/)).toBeVisible()
})

test('consistencia · la visita del estilista no pide las fórmulas de la mascota', async ({ page }) => {
  const v = await visita('Confirmada', 30)
  await sql('UPDATE cita SET id_personal = (SELECT id_personal FROM personal WHERE correo = $2), id_servicio = (SELECT id_servicio FROM servicio WHERE categoria = \'Estética\' AND estado = \'Activo\' ORDER BY id_servicio LIMIT 1) WHERE id_cita = $1',
    [v.id, DEMO.estilista.correo])
  const pedidas: string[] = []
  page.on('request', (r) => { if (/\/mascotas\/\d+\/formulas/.test(r.url())) pedidas.push(r.url()) })
  await iniciarSesion(page, DEMO.estilista.correo, DEMO.estilista.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await page.goto(`/personal/citas/${v.id}`)
  await expect(page.getByRole('link', { name: 'Cómo llegar' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(pedidas).toEqual([])
})
