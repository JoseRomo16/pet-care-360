import { expect, test, type Locator } from '@playwright/test'
import { clienteActivo, comprarPlan, registrarMascota, veterinarioActivo } from './support/api'
import { retirarProfesional, sql, ventanaRelativa } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// QA PR D («salud y pulido»): vacuna vencida en el Inicio, vacuna elegida de una lista, guía al cliente nuevo, servicios que cubre el
// plan, historial del profesional y detalles de perfil y catálogo. Cada prueba usa su propio cliente y mascota.

const HOY_BOGOTA = `(now() AT TIME ZONE 'America/Bogota')::date`

const paso = (dialogo: Locator, nombre: string) =>
  dialogo.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: nombre }).click()

test('un cliente nuevo, sin mascotas, es guiado a «Registra tu primera mascota» desde la tarjeta de visitas', async ({ page }) => {
  const p = propietarioNuevo('nuevo')
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  const visitas = page.getByRole('region', { name: 'Próxima visita' })
  await expect(visitas).toContainText('No tienes visitas programadas')
  await expect(visitas).toContainText('Primero registra a tu mascota')
  await visitas.getByRole('link', { name: 'Registra tu primera mascota' }).click()
  await expect(page).toHaveURL(/\/cliente\/mascotas\/nueva$/)
})

test('vacuna vencida: tarjeta en el Inicio, Agendar con mascota y servicio elegidos y, al vacunar con la vacuna de la lista, la tarjeta desaparece', async ({ browser }) => {
  const p = propietarioNuevo('vacuna')
  const vet = propietarioNuevo('vacunador')
  const mascota = nombreMascota()
  const idVet = await veterinarioActivo(vet) // un veterinario solo para esta prueba: no choca con las citas de los demás
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  // Una vacunación hecha hace 40 días cuyo refuerzo venció hace 5.
  const [anterior] = await sql<{ id_cita: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1, 2, $3, ${HOY_BOGOTA} - 40, '09:00', '09:30', $2, 'Realizada') RETURNING id_cita`, [idMascota, p.direccion, idVet])
  await sql(`INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, proximo_control) VALUES ($1, 'Vacuna antirrábica', 'Aplicada', ${HOY_BOGOTA} - 5)`, [anterior.id_cita])

  const ctxCliente = await browser.newContext()
  const ctxPersonal = await browser.newContext()
  try {
    // 1 · El Inicio del cliente lo dice y el botón lleva a Agendar con todo elegido.
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)
    const aviso = cliente.getByRole('status').filter({ hasText: `${mascota} tiene una vacuna vencida` })
    await expect(aviso).toContainText('Vacuna antirrábica (venció el')
    await aviso.getByRole('link', { name: `Programar vacunación de ${mascota}` }).click()
    await expect(cliente).toHaveURL(new RegExp(`/cliente/agendar\\?mascota=${idMascota}&servicio=2$`))
    // Con todo elegido, el primer paso llega resumido; al abrirlo se ve marcada la misma elección.
    const paso1 = cliente.getByRole('region', { name: 'Mascota y servicio' })
    await expect(paso1).toContainText(mascota, { useInnerText: true })
    await expect(paso1).toContainText('Vacunación', { useInnerText: true })
    await expect(cliente.getByRole('heading', { name: 'Elige el día y la hora' })).toBeVisible()
    await paso1.getByRole('button', { name: /^Cambiar/ }).click()
    await expect(cliente.getByRole('button', { name: new RegExp(`^${mascota}`) })).toHaveAttribute('aria-pressed', 'true')
    await expect(cliente.getByRole('button', { name: /^Vacunación/ })).toHaveAttribute('aria-pressed', 'true')

    // 2 · Llega la visita: el profesional elige la vacuna de la lista (la que la mascota ya tiene, primero).
    const [hoy] = await sql<{ id_cita: number }>(
      `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
       SELECT $1, 2, $4, v.fecha, v.ini, v.fin, $2, 'Confirmada' FROM (${ventanaRelativa("(now() AT TIME ZONE 'America/Bogota')", '$3')}) v
       RETURNING id_cita`, [idMascota, p.direccion, '-10', idVet])
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, vet.correo, vet.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await personal.goto(`/personal/citas/${hoy.id_cita}`)
    await personal.getByRole('button', { name: 'Marcar realizada' }).click()
    await personal.getByRole('button', { name: 'Sí, marcar realizada' }).click()
    const dialogo = personal.getByRole('dialog', { name: `Tratamiento de ${mascota}` })
    await paso(dialogo, 'Tratamiento')
    const lista = dialogo.getByLabel('Vacuna')
    await expect(lista).toHaveValue('Vacuna antirrábica')                                  // propuesta: la que ya tenía (vencida)
    await expect(lista.locator(`optgroup[label="Ya aplicadas a ${mascota}"] option`)).toHaveText(['Vacuna antirrábica'])
    await expect(lista.locator('optgroup[label="Otras vacunas"] option')).not.toHaveCount(0)
    await expect(dialogo.getByLabel('Tipo de tratamiento')).toHaveCount(0)               // ya no es texto libre
    await dialogo.getByLabel('Descripción').fill('Refuerzo aplicado sin novedad.')
    // Sin fecha del próximo control la vacuna quedaría «Sin refuerzo» y no «Al día»: se anota.
    const proximo = new Date(Date.now() + 330 * 86400000).toISOString().slice(0, 10)
    await paso(dialogo, 'Recomendaciones')
    await dialogo.getByLabel('Próximo control').fill(proximo)
    await dialogo.getByRole('button', { name: 'Guardar tratamiento' }).click()
    await expect(personal.getByText('Tratamiento registrado', { exact: true }).first()).toBeVisible()

    // 3 · Es la misma vacuna: el Inicio del cliente ya no la muestra.
    await cliente.goto('/cliente')
    await expect(cliente.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible()
    await expect(cliente.getByText('tiene una vacuna vencida')).toHaveCount(0)
    const [t] = await sql<{ tipo_tratamiento: string }>('SELECT tipo_tratamiento FROM tratamiento WHERE id_cita = $1', [hoy.id_cita])
    expect(t.tipo_tratamiento).toBe('Vacuna antirrábica')
  } finally {
    await ctxCliente.close()
    await ctxPersonal.close()
    await retirarProfesional(idVet)
  }
})

test('Agendar muestra el precio fijo (sin «desde») y marca desde el principio lo que el plan de la mascota cubre', async ({ page }) => {
  const p = propietarioNuevo('plan')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  await comprarPlan(token, idMascota, 1) // Plan Básico: consulta general y baño
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/agendar')
  await expect(page.getByRole('heading', { name: '¿Qué servicio necesitas?' })).toBeVisible()
  const consulta = page.getByRole('button', { name: /^Consulta general/ })
  await expect(consulta).toContainText(/60\.000/)
  await expect(consulta).toContainText('Incluido en tu plan')
  await expect(page.getByRole('button', { name: /^Vacunación/ })).not.toContainText('Incluido en tu plan')
  await expect(page.getByRole('group', { name: '¿Qué servicio necesitas?' })).not.toContainText('desde')
})

test('el profesional ve su historial con la calificación y el comentario de cada visita', async ({ page }) => {
  const p = propietarioNuevo('hist')
  const vet = propietarioNuevo('historiador')
  const mascota = nombreMascota()
  const idVet = await veterinarioActivo(vet)
  try {
    const { token, id_usuario } = await clienteActivo(p)
    const idMascota = await registrarMascota(token, mascota)
    const [c] = await sql<{ id_cita: number }>(
      `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
       VALUES ($1, 1, $3, ${HOY_BOGOTA} - 2, '10:00', '10:40', $2, 'Realizada') RETURNING id_cita`, [idMascota, p.direccion, idVet])
    await sql('INSERT INTO calificacion (id_cita, id_usuario, puntaje, comentario) VALUES ($1, $2, 5, $3)', [c.id_cita, id_usuario, 'Excelente trato con mi mascota'])
    await sql(
      `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
       VALUES ($1, 1, $3, ${HOY_BOGOTA} - 3, '10:00', '10:40', $2, 'Cancelada')`, [idMascota, p.direccion, idVet])

    await iniciarSesion(page, vet.correo, vet.contrasena)
    await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Historial' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Historial' })).toBeVisible()
    const resumen = page.getByRole('list', { name: 'Resumen de tus visitas' })
    await expect(resumen).toContainText('Visitas realizadas')
    await expect(resumen).toContainText('5,0 de 5')
    const fila = page.getByRole('link').filter({ hasText: `Consulta general para ${mascota}` })
    await expect(fila).toHaveCount(1) // la cita cancelada no es una visita atendida
    await expect(fila).toContainText('Excelente trato con mi mascota')
    await expect(fila).toContainText('5 de 5 estrellas')
    await expect(page.getByText(p.correo)).toHaveCount(0) // del cliente no se muestra nada
    await fila.click()
    await expect(page).toHaveURL(new RegExp(`/personal/citas/${c.id_cita}$`))
  } finally {
    await retirarProfesional(idVet)
  }
})

test('detalles: «Baño y peluquería» dice que lo atiende un estilista; el perfil no ofrece «Efectivo» y el profesional no ve la autorización de mascotas', async ({ browser }) => {
  const p = propietarioNuevo('pulido')
  await clienteActivo(p)
  const ctxAdmin = await browser.newContext()
  const ctxCliente = await browser.newContext()
  const ctxPersonal = await browser.newContext()
  try {
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto('/admin/catalogo')
    await admin.getByRole('tab', { name: 'Servicios' }).click()
    await expect(admin.getByRole('row', { name: /^Baño y peluquería/ })).toContainText('Estilista')
    await expect(admin.getByRole('row', { name: /^Consulta general/ })).toContainText('Veterinario')

    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)
    await cliente.goto('/cliente/perfil')
    const medio = cliente.getByLabel('Medio de pago preferido')
    await expect(medio).toBeVisible()
    await expect(medio.locator('option')).toHaveText(['Sin preferencia', 'Tarjeta débito o crédito', 'PSE', 'Otro medio'])
    await expect(cliente.getByText('Datos de salud de tus mascotas')).toBeVisible()

    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await personal.goto('/personal/perfil')
    await expect(personal.getByRole('heading', { name: 'Mis autorizaciones' })).toBeVisible()
    await expect(personal.getByText('Términos y Condiciones y Política de datos')).toBeVisible()
    await expect(personal.getByText('Datos de salud de tus mascotas')).toHaveCount(0)
  } finally {
    await ctxAdmin.close()
    await ctxCliente.close()
    await ctxPersonal.close()
  }
})
