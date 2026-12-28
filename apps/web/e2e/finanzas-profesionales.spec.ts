import { expect, test } from '@playwright/test'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { retirarProfesional, sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { API_URL, DEMO, WEB_URL } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// Finanzas PR 2 (RF-13): el valor de cada visita, el porcentaje de pago al profesional y el registro de lo que se le pagó.
// Cada prueba crea su PROPIO profesional (así su saldo es solo suyo) y mueve sus visitas a un día de 2032 propio.

async function api<T>(metodo: string, ruta: string, token: string, body?: unknown): Promise<T> {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${JSON.stringify(json)}`)
  return json as T
}
async function tokenAdmin(): Promise<string> {
  const r = await fetch(`${API_URL}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: WEB_URL }, body: JSON.stringify({ correo: DEMO.admin.correo, contrasena: DEMO.admin.contrasena }),
  })
  return ((await r.json()) as { token: string }).token
}

test('el administrador define el porcentaje, ve lo producido por una visita realizada y por un cliente ausente, y registra el pago', async ({ page }, info) => {
  const admin = await tokenAdmin()
  const dueno = propietarioNuevo('pfin')
  const vet = propietarioNuevo('vetfin')
  const apellido = `Fin${vet.documento.slice(-5)}`
  const nombre = `Vero ${apellido}`
  const { id_personal: idPersonal } = await api<{ id_personal: number }>('POST', '/personal', admin, {
    numero_documento: vet.documento, nombres: 'Vero', apellidos: apellido, cargo: 'Médico veterinario', tarjeta_profesional: `TP-${vet.documento}`,
    telefono: vet.celular, correo: vet.correo,
  })
  try {
    const { token } = await clienteActivo(dueno)
    const idMascota = await registrarMascota(token, nombreMascota())
    const c1 = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: idPersonal, fecha: diaFuturo(80), hora_inicio: '09:00' })
    const c2 = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: idPersonal, fecha: diaFuturo(80), hora_inicio: '11:00' })
    const dia = `2032-04-${String(10 + info.retry * 3).padStart(2, '0')}`
    const desde = `2032-04-${String(9 + info.retry * 3).padStart(2, '0')}`
    const hasta = `2032-04-${String(11 + info.retry * 3).padStart(2, '0')}`
    for (const id of [c1.idCita, c2.idCita]) {
      await api('PATCH', `/citas/${id}/estado`, admin, { estado: 'Confirmada' })
      await sql(`UPDATE cita SET fecha = (now() AT TIME ZONE 'America/Bogota')::date, hora_inicio = '00:00', hora_fin = '00:30' WHERE id_cita = $1`, [id])
    }
    // Una visita realizada y otra en la que el cliente no estuvo (el profesional hizo el viaje: también produce).
    await api('PATCH', `/citas/${c1.idCita}/estado`, admin, { estado: 'Realizada' })
    await api('PATCH', `/citas/${c2.idCita}/estado`, admin, { estado: 'No atendida', nota: 'Nadie abrió; se llamó dos veces' })
    await sql('UPDATE cita SET fecha = $2 WHERE id_cita = ANY($1)', [[c1.idCita, c2.idCita], dia])
    await sql('UPDATE produccion SET fecha = $2 WHERE id_cita = ANY($1)', [[c1.idCita, c2.idCita], dia])

    await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(page).toHaveURL(/\/admin$/)
    const tablaUrl = `/admin/finanzas?vista=profesionales&periodo=rango&desde=${desde}&hasta=${hasta}`
    await page.goto(tablaUrl)
    await expect(page.getByRole('heading', { level: 1, name: 'Finanzas' })).toBeVisible()
    await expect(page.getByText('Estás viendo pagos de prueba, no dinero real.')).toBeVisible()

    // Sin porcentaje: se ve lo producido (2 × $60.000) pero lo que se le debe queda «Sin definir», nunca $0, y hay una alerta.
    const tabla = page.getByRole('table', { name: 'Producción por profesional' })
    const fila = tabla.getByRole('row').filter({ hasText: nombre })
    await expect(fila).toContainText('120.000')
    await expect(fila).toContainText('Sin definir')
    const sinPorcentaje = page.getByRole('status').filter({ hasText: 'Sin porcentaje de pago:' })
    await expect(sinPorcentaje).toContainText(nombre)

    // Define el porcentaje en Personal: se completan las visitas que estaban sin monto.
    await page.goto('/admin/personal')
    await page.getByRole('searchbox', { name: 'Buscar por nombre o cargo' }).fill(apellido)
    await page.getByRole('row', { name: new RegExp(apellido) }).getByRole('button', { name: /Editar/ }).click()
    const porcentaje = page.getByLabel(/Porcentaje de pago/)
    await expect(page.getByText(/Se aplica al valor de la visita ya con el descuento del plan\. Los cambios rigen para las próximas visitas/)).toBeVisible()
    await porcentaje.fill('101')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Escribe un número entre 0 y 100, con hasta 2 decimales.')).toBeVisible()
    await porcentaje.fill('60')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Cambios guardados')).toBeVisible()

    await page.goto(tablaUrl)
    await expect(fila).toContainText('60 %')
    await expect(fila).toContainText('72.000')                  // 2 × 60.000 × 60 %
    await expect(page.getByRole('status').filter({ hasText: 'Sin porcentaje de pago:' }).filter({ hasText: nombre })).toHaveCount(0)

    // Detalle: las dos visitas, una por una.
    await fila.getByRole('link', { name: nombre }).click()
    await expect(page).toHaveURL(/prof=\d+/)
    const visitas = page.getByRole('table', { name: 'Visitas del profesional' })
    await expect(visitas.getByRole('row')).toHaveCount(3)
    await expect(visitas).toContainText('Realizada')
    await expect(visitas).toContainText('Cliente ausente')
    const cifras = page.getByRole('list', { name: `Cifras de ${nombre}` })
    await expect(cifras).toContainText('72.000')

    // Registrar el pago: el diálogo muestra persona, periodo, visitas y total, y avisa que la app no mueve dinero.
    await page.getByRole('button', { name: 'Registrar pago' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Registrar pago' })
    await expect(dialogo).toContainText(nombre)
    await expect(dialogo).toContainText('72.000')
    await expect(dialogo.getByText('Solo queda registrado; la app no transfiere dinero.')).toBeVisible()
    await dialogo.getByLabel('Medio de pago').selectOption('Transferencia')
    await dialogo.getByLabel(/Nota/).fill('Pago de abril de la prueba')
    await dialogo.getByRole('button', { name: 'Registrar pago' }).click()
    await expect(page.getByText(/Pago registrado: .*72\.000/)).toBeVisible()

    // Ya no queda nada por pagar en el periodo (el botón se desactiva) y el historial lo muestra.
    await expect(page.getByRole('button', { name: 'Registrar pago' })).toBeDisabled()
    await expect(page.getByText('No hay visitas por pagar en este periodo.')).toBeVisible()
    const historial = page.getByRole('table', { name: 'Pagos registrados a este profesional' })
    await expect(historial).toContainText('72.000')
    await expect(historial).toContainText('Pago de abril de la prueba')
    await expect(visitas).toContainText('Pagado')
    await expect.poll(async () => Number((await sql<{ n: number }>('SELECT count(*)::int AS n FROM liquidacion WHERE id_personal = $1', [idPersonal]))[0].n)).toBe(1)
  } finally {
    await retirarProfesional(idPersonal)
  }
})

test('un cliente no puede entrar a la pestaña de profesionales de Finanzas', async ({ page }) => {
  await iniciarSesion(page, DEMO.cliente.correo, DEMO.cliente.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/admin/finanzas?vista=profesionales')
  await expect(page).not.toHaveURL(/\/admin\/finanzas/)
  await expect(page.getByText('Producción por profesional')).toHaveCount(0)
})
