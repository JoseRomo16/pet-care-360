import { expect, test, type Page } from '@playwright/test'
import { citaConfirmadaEn, sql } from './support/bd'
import { diaFuturo } from './support/api'
import { propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// «Clientes» del administrador: buscar → ficha → cita, y volver sin perder la búsqueda. Los clientes se crean en la base (no usan el correo).

async function clienteConHistoria() {
  const p = propietarioNuevo('clientes')
  const [{ id }] = await sql<{ id: number }>(
    `INSERT INTO usuario (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, direccion, ciudad, contrasena_hash, rol, autoriza_datos, correo_verificado)
     VALUES ('CC', $1, 'Inés', $2, $3, $4, $5, 'Pasto', 'sin-acceso', 'Cliente', TRUE, TRUE) RETURNING id_usuario AS id`,
    [p.documento, p.apellidos, p.correo, p.celular, p.direccion])
  const [{ mascota }] = await sql<{ mascota: number }>(
    `INSERT INTO mascota (id_usuario, nombre, especie, raza, sexo, fecha_nacimiento, condiciones_medicas)
     VALUES ($1, 'Canela', 'Canino', 'Criollo', 'H', '2022-03-01', 'Alergia-reservada') RETURNING id_mascota AS mascota`, [id])
  const cita = await citaConfirmadaEn(mascota, p.direccion, { fecha: diaFuturo(45), hora: '09:00' })
  const [{ cancelada }] = await sql<{ cancelada: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1, 3, 2, '2026-01-20', '10:00', '11:00', $2, 'Cancelada') RETURNING id_cita AS cancelada`, [mascota, p.direccion])
  const [{ pago }] = await sql<{ pago: number }>(
    `INSERT INTO pago (id_cita, valor, medio_pago, estado, es_prueba, referencia, proveedor)
     VALUES ($1, 50000, 'PSE', 'Aprobado', TRUE, $2, 'simulada') RETURNING id_pago AS pago`, [cancelada, `E2E-${id}`])
  await sql(`INSERT INTO devolucion (id_pago, id_cita, monto, estado, metodo) VALUES ($1, $2, 50000, 'Pendiente manual', 'manual')`, [pago, cancelada])
  await sql(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente, sin_responder_desde)
             VALUES ($1, 'Cliente', 'pagos', 'No me ha llegado la devolución', gen_random_uuid(), now())`, [id])
  return { p, id, cita, nombre: `Inés ${p.apellidos}` }
}

async function entrarComoAdmin(page: Page) {
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
}

test('buscar → ficha → cita, y al volver la búsqueda sigue ahí', async ({ page }) => {
  const c = await clienteConHistoria()
  await entrarComoAdmin(page)
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Clientes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible()

  // Sin tilde y en minúsculas también lo encuentra; la búsqueda queda en la URL y el documento sale enmascarado.
  await page.getByLabel('Buscar', { exact: true }).fill(`ines ${c.p.apellidos.toLowerCase()}`)
  await expect(page.getByText('1 cliente con esta búsqueda')).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/clientes\?q=ines/)
  await expect(page.getByRole('row').nth(1)).toContainText('Canela')
  await expect(page.locator('main')).not.toContainText(c.p.documento)

  await page.getByRole('link', { name: c.nombre }).click()
  await expect(page.getByRole('heading', { level: 1, name: c.nombre })).toBeVisible()
  const main = page.locator('main')
  await expect(main).toContainText(c.p.documento)
  await expect(main).toContainText(c.p.correo)
  await expect(main).not.toContainText('Alergia-reservada')
  await expect(page.getByRole('link', { name: /Solicitud de ayuda sin responder: No me ha llegado la devolución/ })).toBeVisible()

  // La cita se abre desde la ficha y su propietario enlaza de vuelta.
  await page.getByRole('list', { name: 'Próximas citas' }).getByRole('link', { name: /Consulta general · Canela/ }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/citas/${c.cita}$`))
  await page.getByRole('link', { name: c.nombre }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/clientes/${c.id}$`))

  await page.goBack()
  await page.goBack()
  await page.getByRole('link', { name: 'Volver a clientes' }).click()
  await expect(page.getByLabel('Buscar', { exact: true })).toHaveValue(`ines ${c.p.apellidos.toLowerCase()}`)
  await expect(page.getByText('1 cliente con esta búsqueda')).toBeVisible()
})

test('atajos de la ficha: agendar con la mascota ya elegida y abrir su devolución', async ({ page }) => {
  const c = await clienteConHistoria()
  await entrarComoAdmin(page)
  await page.goto(`/admin/clientes/${c.id}`)
  await page.getByRole('link', { name: 'Agendar una cita para Canela' }).click()
  await expect(page.getByText(`Agendas para Canela, de ${c.nombre}.`)).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Servicio' })).toBeVisible()
  expect(page.url()).not.toContain('Canela')

  await page.goBack()
  await page.getByRole('list', { name: 'Devoluciones' }).getByRole('link').click()
  await expect(page.getByRole('list', { name: 'Devoluciones' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('link', { name: c.nombre })).toBeVisible()
  await page.getByRole('button', { name: 'Ver todas las devoluciones' }).click()
  await expect(page.getByLabel('Estado')).toBeVisible()
})

test('sin resultados, cliente inexistente y fallo de la API', async ({ page }) => {
  await entrarComoAdmin(page)
  await page.goto('/admin/clientes?q=nadie-se-llama-asi')
  await expect(page.getByRole('heading', { name: 'Nadie coincide con la búsqueda' })).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click()
  await expect(page).toHaveURL(/\/admin\/clientes$/)
  await expect(page.getByRole('link', { name: 'Laura Gómez' })).toBeVisible()

  await page.goto('/admin/clientes/2147483647')
  await expect(page.getByText('No encontramos lo que buscas')).toBeVisible()

  await page.route('**/api/v1/clientes?**', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 'X', message: 'Falla de prueba' } }) }))
  await page.goto('/admin/clientes')
  await expect(page.getByText('No se pudo cargar la información')).toBeVisible()
})

test('en el celular se llega a Clientes desde el menú de cuenta y desde el Panel, y la lista son tarjetas', async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await contexto.newPage()
  try {
    await entrarComoAdmin(page)
    await page.getByRole('main').getByRole('link', { name: 'Clientes' }).click()
    await expect(page).toHaveURL(/\/admin\/clientes$/)
    await expect(page.getByRole('list', { name: 'Clientes por orden alfabético' })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await page.goto('/admin/citas')
    await page.getByRole('button', { name: /Menú de cuenta/ }).click()
    for (const destino of ['Clientes', 'Devoluciones', 'Solicitudes de ayuda']) await expect(page.getByRole('menuitem', { name: destino })).toBeInViewport()
    await page.getByRole('menuitem', { name: 'Clientes' }).click()
    await expect(page).toHaveURL(/\/admin\/clientes$/)
  } finally { await contexto.close() }
})
