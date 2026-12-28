import { expect, test } from '@playwright/test'
import { sumarDiasHabiles } from '../../api/src/utils/diasHabiles.js'
import { clienteActivo } from './support/api'
import { sql } from './support/bd'
import { esperarCorreo } from './support/correo'
import { propietarioNuevo } from './support/datos'
import { API_URL, DEMO, WEB_URL } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// «Necesito ayuda»: la persona escribe, el administrador responde en la bandeja, la persona lo ve y cierra. Cada prueba usa su propia persona y su propio asunto.

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const asuntoUnico = (t: string) => `${t} ${Math.random().toString(36).slice(2, 8)}`

/** Una solicitud general creada por la API (para llenar el tope sin recorrer el formulario tres veces). */
async function solicitudPorApi(token: string, n: number) {
  const r = await fetch(`${API_URL}/ayuda/solicitudes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, Authorization: `Bearer ${token}` },
    body: JSON.stringify({ clave: crypto.randomUUID(), categoria: 'app', asunto: `Relleno ${n}`, mensaje: `Solicitud de relleno número ${n} para el tope.` }),
  })
  expect(r.status).toBe(201)
}

test('de punta a punta: consulta de datos personales → correo de acuse → el administrador responde → la persona ve la respuesta (sin el texto en el correo) → cierra → el administrador la reabre', async ({ browser }) => {
  const p = propietarioNuevo('ayuda')
  const asunto = asuntoUnico('Mis datos')
  const mensaje = 'Quiero saber qué datos míos tienen y para qué los usan. <b>Gracias</b> & saludos.'
  const respuesta = 'Tenemos tu nombre, correo, teléfono y las mascotas que registraste; los usamos para atender tus visitas.'
  await clienteActivo(p)
  const ctxCliente = await browser.newContext()
  const ctxAdmin = await browser.newContext()
  try {
    // 1 · La persona abre «Necesito ayuda» y elige «Mis datos personales» → consulta.
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)
    await cliente.goto('/cliente/ayuda')
    await expect(cliente.getByRole('heading', { level: 2, name: 'Aún no nos has escrito' })).toBeVisible()
    await cliente.getByRole('link', { name: 'Necesito ayuda' }).first().click()
    await cliente.getByLabel('¿De qué se trata?').selectOption({ label: 'Mis datos personales' })
    // Sin elegir consulta o reclamo no se envía, y se explica por qué.
    await cliente.getByLabel('Asunto').fill(asunto)
    await cliente.getByLabel('Cuéntanos qué pasó').fill(mensaje)
    await cliente.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(cliente.getByText('Elige si es una consulta o un reclamo.')).toBeVisible()
    await cliente.getByRole('radio', { name: /Consulta · 10 días hábiles/ }).check()
    await cliente.getByRole('button', { name: 'Enviar solicitud' }).click()

    // 2 · Queda abierta, con su plazo de 10 días hábiles (calculado con los festivos), y el texto se muestra tal cual (sin interpretarlo).
    await expect(cliente.getByRole('heading', { level: 1, name: asunto })).toBeVisible()
    await expect(cliente.getByText('Abierta', { exact: true })).toBeVisible()
    await expect(cliente.getByText(/Vence el .* · quedan \d+ días hábiles/).first()).toBeVisible()
    await expect(cliente.getByText('<b>Gracias</b> & saludos.', { exact: false })).toBeVisible()
    await expect(cliente.locator('.pc-ayuda-mensaje__texto b')).toHaveCount(0)
    const [fila] = await sql<{ id_solicitud: number; tipo_datos: string; fecha_limite: string }>(
      `SELECT id_solicitud, tipo_datos, to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite FROM soporte_solicitud WHERE asunto = $1`, [asunto])
    expect(fila.tipo_datos).toBe('consulta')
    expect(fila.fecha_limite).toBe(sumarDiasHabiles(hoyBogota(), 10))
    const acuse = await esperarCorreo(p.correo, /Recibimos tu solicitud #\d+/)
    // En «datos personales» el correo NO repite el asunto ni el texto: solo número, tipo, plazo y enlace.
    expect(acuse.Text).not.toContain(asunto)
    expect(acuse.Text).not.toContain('Gracias')
    expect(acuse.Text).toContain('consulta')
    expect(acuse.Text).toContain('10 días hábiles')

    // 3 · El administrador la ve en la bandeja (con su plazo), la abre y responde.
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto('/admin/ayuda')
    await expect(admin.getByRole('heading', { level: 1, name: 'Solicitudes de ayuda' })).toBeVisible()
    const enBandeja = admin.getByRole('link', { name: new RegExp(asunto) })
    await expect(enBandeja).toContainText(/Vence el/)
    await enBandeja.click()
    await expect(admin.getByRole('heading', { level: 1, name: asunto })).toBeVisible()
    await expect(admin.getByText(p.correo)).toBeVisible()
    // Mientras el equipo no responda, no se puede cerrar una de datos personales (el botón ni aparece).
    await expect(admin.getByRole('button', { name: 'Cerrar solicitud' })).toHaveCount(0)
    await expect(admin.getByText(/Para cerrarla, primero respóndela/)).toBeVisible()
    await admin.getByLabel('Tu respuesta').fill(respuesta)
    await admin.getByRole('button', { name: 'Enviar respuesta' }).click()
    await expect(admin.getByText('Respuesta enviada', { exact: true })).toBeVisible()
    await expect(admin.getByText('Respondida', { exact: true }).first()).toBeVisible()
    // Ya respondida: el plazo dejó de correr, la alerta lo dice distinto y ahora sí se puede cerrar.
    await expect(admin.getByText(/Ya respondiste el .*\./)).toBeVisible()
    await expect(admin.getByText(/Ciérrala si quedó resuelta/)).toBeVisible()
    await expect(admin.getByRole('button', { name: 'Cerrar solicitud' })).toBeVisible()

    // 4 · A la persona le llega el aviso SIN el texto (es un tema de datos personales) y ve el punto de «respuesta nueva».
    const aviso = await esperarCorreo(p.correo, /Respuesta a tu solicitud #\d+/)
    expect(aviso.Text).not.toContain('Tenemos tu nombre')
    expect(aviso.Text).toContain(`/cliente/ayuda/${fila.id_solicitud}`)
    await cliente.goto('/cliente')
    const lateral = cliente.getByRole('navigation', { name: 'Principal' })
    await expect(lateral.getByRole('link', { name: /Ayuda.*1 respuesta nueva/ })).toBeVisible()
    await lateral.getByRole('link', { name: /Ayuda/ }).click()
    await expect(cliente.getByRole('listitem').filter({ hasText: asunto })).toContainText('Respuesta nueva')
    await cliente.getByRole('link', { name: new RegExp(asunto) }).click()
    await expect(cliente.getByText(respuesta)).toBeVisible()
    // Al leerla, el aviso se apaga.
    await expect(lateral.getByRole('link', { name: 'Ayuda', exact: true })).toBeVisible()

    // 5 · La persona cierra su solicitud: ya no puede escribir en ella.
    await cliente.getByRole('button', { name: 'Cerrar solicitud' }).click()
    await cliente.getByRole('dialog').getByRole('button', { name: 'Cerrar solicitud' }).click()
    await expect(cliente.getByText('Esta solicitud está cerrada.')).toBeVisible()
    await expect(cliente.getByLabel('Escribe un mensaje')).toHaveCount(0)
    await expect(cliente.getByRole('link', { name: 'Nueva solicitud' })).toBeVisible()

    // 6 · El administrador la ve en «Cerradas» y puede reabrirla.
    await admin.goto('/admin/ayuda')
    await admin.getByRole('tab', { name: 'Cerradas' }).click()
    await admin.getByRole('link', { name: new RegExp(asunto) }).click()
    await expect(admin.getByText('La persona cerró esta solicitud.')).toBeVisible()
    await admin.getByRole('button', { name: 'Reabrir' }).click()
    await expect(admin.getByText('Solicitud reabierta', { exact: true })).toBeVisible()
    await expect(admin.getByLabel('Tu respuesta')).toBeVisible()
  } finally {
    await ctxCliente.close()
    await ctxAdmin.close()
  }
})

test('el tope de solicitudes abiertas no hace perder lo escrito y ofrece el correo de soporte con el texto puesto', async ({ page }) => {
  const p = propietarioNuevo('ayuda-tope')
  const { token } = await clienteActivo(p)
  for (const n of [1, 2, 3]) await solicitudPorApi(token, n)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/ayuda/nueva')
  const asunto = asuntoUnico('Cobro repetido')
  const mensaje = 'Me aparece dos veces el cobro de mi plan en el extracto del banco.'
  await page.getByLabel('¿De qué se trata?').selectOption({ label: 'Pagos' })
  await page.getByLabel('Asunto').fill(asunto)
  await page.getByLabel('Cuéntanos qué pasó').fill(mensaje)
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()

  await expect(page.getByText('Por ahora no podemos recibir más desde la app.')).toBeVisible()
  await expect(page.getByText(/Ya tienes 3 solicitudes sin cerrar/)).toBeVisible()
  // Lo escrito sigue ahí y, tras recargar, también (borrador de la sesión).
  await expect(page.getByLabel('Asunto')).toHaveValue(asunto)
  await expect(page.getByLabel('Cuéntanos qué pasó')).toHaveValue(mensaje)
  const correo = page.getByRole('link', { name: /^Escribir a / })
  await expect(correo).toHaveAttribute('href', new RegExp(`^mailto:.*subject=${encodeURIComponent(`Necesito ayuda: ${asunto}`)}`))
  await expect(correo).toHaveAttribute('href', new RegExp(encodeURIComponent(mensaje).slice(0, 40)))
  await page.reload()
  await expect(page.getByLabel('Asunto')).toHaveValue(asunto)
  await expect(page.getByLabel('Cuéntanos qué pasó')).toHaveValue(mensaje)
  expect(await sql(`SELECT 1 FROM soporte_solicitud WHERE asunto = $1`, [asunto])).toHaveLength(0)
})

test('una solicitud ajena no se puede abrir, y /ayuda ofrece escribir desde la app solo a quien tiene sesión', async ({ browser }) => {
  const dueno = propietarioNuevo('ayuda-dueno')
  const otro = propietarioNuevo('ayuda-otro')
  const { token } = await clienteActivo(dueno)
  await clienteActivo(otro)
  await solicitudPorApi(token, 1)
  const [{ id_solicitud: id }] = await sql<{ id_solicitud: number }>(
    `SELECT s.id_solicitud FROM soporte_solicitud s JOIN usuario u ON u.id_usuario = s.id_usuario WHERE u.correo = $1`, [dueno.correo])

  const ctx = await browser.newContext()
  try {
    const page = await ctx.newPage()
    // Sin sesión, /ayuda manda a iniciar sesión (y mantiene el correo como salida).
    await page.goto('/ayuda')
    await expect(page.getByRole('heading', { level: 2, name: /¿No encontraste lo que buscabas\?/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'inicia sesión' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Necesito ayuda' })).toHaveCount(0)

    await iniciarSesion(page, otro.correo, otro.contrasena)
    await expect(page).toHaveURL(/\/cliente$/)
    await page.goto('/ayuda')
    await expect(page.getByRole('link', { name: 'Necesito ayuda' })).toHaveAttribute('href', '/cliente/ayuda/nueva')
    // La solicitud de otra persona se ve como «no encontrada», no como «prohibida».
    await page.goto(`/cliente/ayuda/${id}`)
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible()
  } finally {
    await ctx.close()
  }
})
