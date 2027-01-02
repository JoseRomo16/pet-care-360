import { crc32, deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { citaConfirmadaEn, conCondiciones, sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { API_URL, DEMO, WEB_URL } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// Recorrido completo entre roles y casos difíciles que las demás pruebas no cubren: aislamiento entre cuentas,
// dos clientes por el mismo horario, red lenta o caída, sesión vencida, textos raros y visitas con fórmula.

/** PNG gris liso de 300 × 100: firma ficticia (la API rechaza las demasiado pequeñas). */
function png(ancho = 300, alto = 100): Buffer {
  const trozo = (tipo: string, datos: Buffer) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos]), largo = Buffer.alloc(4), suma = Buffer.alloc(4)
    largo.writeUInt32BE(datos.length); suma.writeUInt32BE(crc32(cuerpo) >>> 0)
    return Buffer.concat([largo, cuerpo, suma])
  }
  const cab = Buffer.alloc(13); cab.writeUInt32BE(ancho, 0); cab.writeUInt32BE(alto, 4); cab.set([8, 2, 0, 0, 0], 8)
  const filas = Buffer.alloc((ancho * 3 + 1) * alto, 60)
  for (let y = 0; y < alto; y++) filas[y * (ancho * 3 + 1)] = 0
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), trozo('IHDR', cab), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))])
}
const PNG = png()
const ponerFirma = () => sql(`INSERT INTO personal_firma (id_personal, imagen, tipo) VALUES (1, $1, 'image/png')
  ON CONFLICT (id_personal) DO UPDATE SET imagen = EXCLUDED.imagen`, [PNG])

async function api(metodo: string, ruta: string, token?: string, body?: unknown) {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { estado: r.status, json: (await r.json().catch(() => ({}))) as Record<string, any> }
}
const entrar = async (c: { correo: string; contrasena: string }) =>
  (await api('POST', '/auth/login', undefined, { correo: c.correo, contrasena: c.contrasena })).json.token as string

const receta = (extra: object = {}) => ({
  clave: crypto.randomUUID(), peso_kg: 12.5, alergias_revisadas: true, sin_control_especial: true,
  medicamentos: [{ nombre: 'Medicamento de prueba', forma: 'Tableta', via: 'Oral', cantidad: { valor: 1, unidad: 'caja' },
    etapas: [{ dosis: '1 tableta', frecuencia: 'Cada 12 horas', duracion: { tipo: 'dias', dias: 5 } }] }], ...extra,
})

async function escenario(etiqueta: string) {
  const dueno = propietarioNuevo(etiqueta)
  const mascota = nombreMascota()
  const { token } = await clienteActivo(dueno)
  const idMascota = await registrarMascota(token, mascota)
  return { dueno, mascota, token, idMascota }
}

async function abrirFormula(page: Page, mascota: string) {
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('dialog', { name: 'Más opciones' }).getByRole('button', { name: 'Formular' }).click()
  const d = page.getByRole('dialog', { name: `Fórmula para ${mascota}` })
  const paso = (n: string) => d.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: n }).click()
  await paso('Valoración')
  await d.getByLabel('Peso (kg)').fill('12.5')
  await paso('Fórmula')
  await d.getByRole('button', { name: 'Agregar medicamento' }).click()
  for (const [campo, v] of [['Nombre genérico', 'Medicamento de prueba'], ['Forma', 'Tableta'], ['Vía', 'Oral'], ['Unidad', 'caja'], ['Dosis', '1 tableta'], ['Frecuencia', 'Cada 12 horas']])
    await d.getByLabel(campo).fill(v)
  await d.getByLabel('Cantidad', { exact: true }).fill('1')
  await d.getByLabel('Días', { exact: true }).fill('5')
  await d.getByRole('button', { name: 'Revisar y emitir' }).click()
  await d.getByRole('checkbox', { name: /Revisé las alergias/ }).check()
  await d.getByRole('checkbox', { name: /control especial/ }).check()
  return d
}

test.beforeAll(ponerFirma)

test('aislamiento: ninguna cuenta ve ni toca lo de otra (propietario, estilista, veterinario y sin sesión)', async () => {
  const a = await escenario('aisla')
  const b = await escenario('aislb')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  const pago = await pagarCita(a.token, { id_mascota: a.idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(80), hora_inicio: '09:00' })
  const vet = await entrar(DEMO.veterinario), est = await entrar(DEMO.estilista), admin = await entrar(DEMO.admin)
  const f = await api('POST', `/citas/${idCita}/formula`, vet, receta())
  expect(f.estado, JSON.stringify(f.json)).toBe(201)
  const idFormula = (f.json.formula ?? f.json).id_formula
  const leer = [`/mascotas/${a.idMascota}`, `/mascotas/${a.idMascota}/historial`, `/mascotas/${a.idMascota}/salud`, `/citas/${idCita}`, `/citas/${pago.idCita}`,
    `/formulas/${idFormula}`, `/formulas/${idFormula}/pdf`, `/pagos/${pago.referencia}`]
  for (const ruta of leer) {
    expect.soft((await api('GET', ruta)).estado, `sin sesión ${ruta}`).toBe(401)
    expect.soft([403, 404], `otro propietario ${ruta}`).toContain((await api('GET', ruta, b.token)).estado)
    expect.soft([403, 404], `estilista sin la visita ${ruta}`).toContain((await api('GET', ruta, est)).estado)
  }
  const tocar: [string, string, unknown?][] = [
    ['PATCH', `/mascotas/${a.idMascota}`, { nombre: 'Robado' }], ['DELETE', `/mascotas/${a.idMascota}`],
    ['PATCH', `/citas/${pago.idCita}/estado`, { estado: 'Cancelada' }], ['PATCH', `/citas/${pago.idCita}/reprogramar`, { fecha: diaFuturo(81), hora_inicio: '10:00' }],
    ['POST', `/mascotas/${a.idMascota}/medicamentos`, { nombre: 'X' }], ['POST', `/formulas/${idFormula}/anular`, { motivo: 'No es mía' }],
    ['POST', `/citas/${idCita}/formula`, receta()], ['POST', `/pagos/${pago.referencia}/simular`, { resultado: 'rechazado' }]]
  for (const [m, ruta, body] of tocar) for (const [quien, t] of [['otro propietario', b.token], ['estilista', est]] as const)
    expect.soft([400, 403, 404], `${quien} ${m} ${ruta}`).toContain((await api(m, ruta, t, body)).estado)
  for (const ruta of ['/finanzas/resumen', '/personal', '/devoluciones', '/mascotas/buscar?q=a']) for (const t of [a.token, vet, est])
    expect.soft((await api('GET', ruta, t)).estado, `solo administración ${ruta}`).toBe(403)
  // La administración ve el resumen, no el contenido clínico ni el PDF.
  expect.soft([403, 404]).toContain((await api('GET', `/formulas/${idFormula}/pdf`, admin)).estado)
  expect((await sql<{ nombre: string }>('SELECT nombre FROM mascota WHERE id_mascota=$1', [a.idMascota]))[0].nombre).toBe(a.mascota)
})

test('dos propietarios por el mismo horario y un doble clic: solo queda una visita', async () => {
  const [a, b] = [await escenario('choque1'), await escenario('choque2')]
  // Un día sin visitas del profesional: en una segunda corrida sobre la misma base, el de la anterior ya está ocupado.
  let fecha = diaFuturo(85)
  while ((await sql(`SELECT 1 FROM cita WHERE id_personal=1 AND fecha=$1 AND estado<>'Cancelada'`, [fecha])).length) fecha = diaFuturo(1, fecha)
  const cuerpo = (id: number) => ({ id_mascota: id, id_servicio: 1, id_personal: 1, fecha, hora_inicio: '11:00', medio_pago: 'Tarjeta' })
  const r = await Promise.all([api('POST', '/pagos/checkout-cita', a.token, cuerpo(a.idMascota)), api('POST', '/pagos/checkout-cita', b.token, cuerpo(b.idMascota)),
    api('POST', '/pagos/checkout-cita', a.token, cuerpo(a.idMascota)), api('POST', '/pagos/checkout-cita', b.token, cuerpo(b.idMascota))])
  // Repetir el mismo pedido devuelve la misma reserva; lo que no puede haber es dos visitas.
  expect(new Set(r.filter((x) => x.estado < 300).map((x) => x.json.pago.referencia)).size).toBe(1)
  expect(await sql(`SELECT 1 FROM cita WHERE id_personal=1 AND fecha=$1 AND hora_inicio='11:00' AND estado<>'Cancelada'`, [fecha])).toHaveLength(1)
  for (const x of r.filter((y) => y.estado >= 300)) expect(x.estado, JSON.stringify(x.json)).toBe(422)
})

test('emitir dos veces a la vez deja una sola fórmula vigente', async () => {
  const a = await escenario('doble')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  const vet = await entrar(DEMO.veterinario)
  const r = await Promise.all([api('POST', `/citas/${idCita}/formula`, vet, receta()), api('POST', `/citas/${idCita}/formula`, vet, receta())])
  expect(r.map((x) => x.estado).sort()).toEqual([201, 409])
})

test('con la red lenta, al emitir y al anular la pantalla no muestra el estado anterior como si fuera el actual', async ({ page }) => {
  const a = await escenario('lenta')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await page.goto(`/personal/citas/${idCita}`)
  const d = await abrirFormula(page, a.mascota)
  await page.route(`${API_URL}/**`, async (r) => { if (r.request().method() === 'GET') await new Promise((ok) => setTimeout(ok, 4000)); await r.continue() })
  await d.getByRole('button', { name: 'Emitir fórmula' }).click()
  await page.getByRole('dialog', { name: '¿Emitir la fórmula?' }).getByRole('button', { name: 'Sí, emitir' }).click()
  await expect(page.getByText(/Fórmula F-\d{4}-\d{6} emitida/).first()).toBeVisible({ timeout: 20_000 })
  const region = page.getByRole('region', { name: 'Fórmula', exact: true })
  await expect.soft(region.getByText('Vigente'), 'recién emitida, la fórmula debe verse').toBeVisible({ timeout: 1500 })
  await expect(region.getByText('Vigente')).toBeVisible({ timeout: 20_000 })
  await region.getByRole('button', { name: /^Anular/ }).click()
  const anular = page.getByRole('dialog', { name: 'Anular la fórmula' })
  await anular.getByLabel('Motivo').fill('Prueba')
  await anular.getByRole('button', { name: 'Anular fórmula' }).click()
  await expect(page.getByText('Fórmula anulada').first()).toBeVisible({ timeout: 20_000 })
  await expect.soft(region.getByText('Vigente'), 'recién anulada, no debe seguir diciendo «Vigente»').toHaveCount(0, { timeout: 1500 })
})

test('el peso de la fórmula y el de la ficha son el mismo dato', async () => {
  const a = await escenario('peso')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  const vet = await entrar(DEMO.veterinario)
  await sql(`UPDATE cita SET estado='Realizada' WHERE id_cita=$1`, [idCita])
  const t = await api('POST', `/citas/${idCita}/tratamiento`, vet, { tipo_tratamiento: 'Consulta', descripcion: 'Control', peso_kg: 12 })
  expect(t.estado, JSON.stringify(t.json)).toBe(201)
  const f = await api('POST', `/citas/${idCita}/formula`, vet, receta({ peso_kg: 12.4 }))
  expect(f.estado, JSON.stringify(f.json)).toBe(201)
  const ficha = (await api('GET', `/mascotas/${a.idMascota}`, a.token)).json
  const hist = (await api('GET', `/mascotas/${a.idMascota}/historial`, a.token)).json
  const pesos = new Set((JSON.stringify(hist).match(/"peso_kg":"?([\d.]+)/g) ?? []).map((x) => Number(x.replace(/[^\d.]/g, ''))))
  expect([...pesos]).toContain(Number(ficha.peso_kg))
})

test('una visita con fórmula vigente no puede terminar cancelada o «No atendida» dejando la fórmula vigente', async () => {
  for (const estado of ['Cancelada', 'No atendida']) {
    const a = await escenario('canc')
    const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -61 })
    const vet = await entrar(DEMO.veterinario), admin = await entrar(DEMO.admin)
    expect((await api('POST', `/citas/${idCita}/formula`, vet, receta())).estado).toBe(201)
    // «Cancelada» la hace la administración; «No atendida», el profesional que fue.
    const r = await api('PATCH', `/citas/${idCita}/estado`, estado === 'Cancelada' ? admin : vet,
      estado === 'Cancelada' ? { estado, nota: 'Lo pidió el cliente' } : { estado, nota: 'No abrió nadie', motivo: 'Cliente ausente' })
    const [c] = await sql<{ estado: string; vigente: boolean }>('SELECT c.estado, f.anulada_en IS NULL AS vigente FROM cita c JOIN formula f USING(id_cita) WHERE c.id_cita=$1', [idCita])
    expect.soft(c.vigente && c.estado === estado, `${estado} con fórmula vigente`).toBe(false)
  }
})

test('sin conexión al registrar la mascota: avisa, conserva lo escrito y no la crea dos veces', async ({ page, context }) => {
  const p = propietarioNuevo('red'); const nombre = nombreMascota()
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/mascotas/nueva')
  await page.getByLabel('Nombre', { exact: true }).fill(nombre)
  await page.getByLabel('Condiciones médicas').fill('Alergia al pollo')
  await page.getByRole('checkbox', { name: /Autorizo el tratamiento de los datos de salud/ }).check()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Registrar mascota' }).click()
  await expect(page.getByText(/conexión|internet/i).first()).toBeVisible()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(nombre)
  await expect(page.getByLabel('Condiciones médicas')).toHaveValue('Alergia al pollo')
  await context.setOffline(false)
  const boton = page.getByRole('button', { name: 'Registrar mascota' })
  await page.waitForTimeout(3000)
  if (await boton.isVisible() && await boton.isEnabled()) await boton.click()
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible()
  expect(await sql('SELECT 1 FROM mascota WHERE nombre=$1', [nombre])).toHaveLength(1)
})

test('sesión cerrada desde el servidor: lleva al acceso con explicación, y «Atrás» tras salir no muestra datos', async ({ page }) => {
  const a = await escenario('sesion')
  await iniciarSesion(page, a.dueno.correo, a.dueno.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto(`/cliente/mascotas/${a.idMascota}`)
  await expect(page.getByRole('heading', { level: 1, name: a.mascota })).toBeVisible()
  // Cambia la contraseña desde otro equipo: esta sesión deja de valer.
  const nueva = 'Otra2026xyz'
  expect((await api('POST', '/perfil/contrasena', a.token, { actual: a.dueno.contrasena, nueva })).estado).toBeLessThan(300)
  a.dueno.contrasena = nueva
  await page.goto('/cliente/citas')
  await expect(page).toHaveURL(/\/acceso/)
  await expect.soft(page.getByText(/sesión/i).filter({ hasText: /venc|expir|termin|cerr|vuelve/i }).first(), 'dice por qué salió').toBeVisible()
  await iniciarSesion(page, a.dueno.correo, a.dueno.contrasena)
  await expect(page).toHaveURL(/\/cliente/)
  await page.goto(`/cliente/mascotas/${a.idMascota}`)
  await expect(page.getByRole('heading', { level: 1, name: a.mascota })).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/acceso/)
  await page.goBack()
  await page.waitForTimeout(1500)
  await expect(page.getByText(a.mascota)).toHaveCount(0)
})

test('textos difíciles: nombre largo, tildes, emoji y etiquetas HTML se ven tal cual, sin romper el celular ni la fórmula', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const a = await escenario('texto')
  const raro = '<b>Ñandú</b> & "Ñoño" Maximiliano 🐶'
  const nombre = raro
  expect((await api('PATCH', `/mascotas/${a.idMascota}`, a.token, { nombre })).estado).toBe(200)
  await conCondiciones(a.idMascota, 'Alergia a la penicilina; <script>alert(1)</script> ' + 'epilepsia '.repeat(20))
  const idCita = await citaConfirmadaEn(a.idMascota, 'Carrera 22 #30-63, Conjunto Residencial muy largo, Torre 4, apartamento 1204', { minutos: -5 })
  const vet = await entrar(DEMO.veterinario)
  const f = await api('POST', `/citas/${idCita}/formula`, vet, receta())
  expect.soft(f.estado).toBe(201)
  await iniciarSesion(page, a.dueno.correo, a.dueno.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  for (const ruta of ['/cliente', '/cliente/mascotas', `/cliente/mascotas/${a.idMascota}`, `/cliente/citas/${idCita}`]) {
    await page.goto(ruta)
    await expect(page.getByText(nombre).first()).toBeVisible()
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `desborde en ${ruta}`).toBe(0)
  }
})

test('de punta a punta con fórmula: el propietario ve la fórmula vigente, su medicamento y, al anularla, que ya no vale', async ({ browser }) => {
  const a = await escenario('punta')
  await conCondiciones(a.idMascota, 'Alergia a la penicilina')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  const cv = await browser.newContext(), cc = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const v = await cv.newPage(), c = await cc.newPage()
  await iniciarSesion(v, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(v.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await iniciarSesion(c, a.dueno.correo, a.dueno.contrasena)
  await expect(c).toHaveURL(/\/cliente$/)
  await v.goto(`/personal/citas/${idCita}`)
  const d = await abrirFormula(v, a.mascota)
  await expect(d.getByText(/penicilina/).first()).toBeVisible()
  await d.getByRole('button', { name: 'Emitir fórmula' }).click()
  await v.getByRole('dialog', { name: '¿Emitir la fórmula?' }).getByRole('button', { name: 'Sí, emitir' }).click()
  await expect(v.getByText(/Fórmula F-\d{4}-\d{6} emitida/).first()).toBeVisible()
  await c.goto(`/cliente/mascotas/${a.idMascota}`)
  await expect(c.getByText('Medicamento de prueba').first()).toBeVisible()
  await c.goto(`/cliente/citas/${idCita}`)
  const rc = c.getByRole('region', { name: 'Fórmula', exact: true })
  await expect(rc.getByText('Vigente')).toBeVisible()
  const [pdf] = await Promise.all([c.waitForEvent('download'), rc.getByRole('button', { name: /Descargar PDF/ }).click()])
  expect(pdf.suggestedFilename()).toMatch(/^formula-F-.*\.pdf$/)
  const rv = v.getByRole('region', { name: 'Fórmula', exact: true })
  await rv.getByRole('button', { name: /^Anular/ }).click()
  const an = v.getByRole('dialog', { name: 'Anular la fórmula' })
  await an.getByLabel('Motivo').fill('Cambio de tratamiento')
  await an.getByRole('button', { name: 'Anular fórmula' }).click()
  await expect(rv.getByText('Anulada', { exact: true })).toBeVisible()
  await c.reload()
  await expect(rc.getByText('Anulada', { exact: true })).toBeVisible()
  const [pdf2] = await Promise.all([c.waitForEvent('download'), rc.getByRole('button', { name: /Descargar PDF/ }).click()])
  expect(pdf2.suggestedFilename()).toMatch(/\.pdf$/)
  await c.goto(`/cliente/mascotas/${a.idMascota}`)
  await expect(c.getByText('No hay medicamentos registrados.')).toBeVisible()
  await cv.close(); await cc.close()
})

test('una alergia escrita en «Condiciones médicas» nunca convive con «Ninguna registrada» (propietario y veterinario)', async ({ browser }) => {
  const a = await escenario('alergia')
  await conCondiciones(a.idMascota, 'Alergia a la penicilina')
  const idCita = await citaConfirmadaEn(a.idMascota, 'Calle 1', { minutos: -5 })
  const cv = await browser.newContext({ viewport: { width: 1280, height: 900 } }), cc = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const v = await cv.newPage(), c = await cc.newPage()
  await iniciarSesion(c, a.dueno.correo, a.dueno.contrasena)
  await expect(c).toHaveURL(/\/cliente$/)
  await c.goto(`/cliente/mascotas/${a.idMascota}`)
  await expect(c.getByText('Alergia a la penicilina').first()).toBeVisible()
  await expect.soft(c.getByText(/^ninguna registrada\.?$/i), 'ficha del propietario').toHaveCount(0)
  await iniciarSesion(v, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(v.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  await v.goto(`/personal/citas/${idCita}`)
  await expect(v.getByText('Antes de atender')).toBeVisible()
  await v.waitForLoadState('networkidle')
  await expect.soft(v.getByText(/^ninguna registrada\.?$/i), 'visita del veterinario').toHaveCount(0)
  await v.getByRole('button', { name: 'Más opciones' }).click()
  await v.getByRole('dialog', { name: 'Más opciones' }).getByRole('button', { name: 'Formular' }).click()
  const d = v.getByRole('dialog', { name: `Fórmula para ${a.mascota}` })
  for (const p of ['Antes', 'Fórmula', 'Revisar']) {
    await d.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: p }).click()
    await expect.soft(d.getByText(/ninguna registrada/i), `paso ${p}`).toHaveCount(0)
  }
  await cv.close(); await cc.close()
})
