import { expect, test } from '@playwright/test'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota } from './support/api'
import { citaConfirmadaDeHoy, citaConfirmadaEn, conCondiciones } from './support/bd'
import { esperarCorreo } from './support/correo'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

test('el personal avisa «voy en camino»: el cliente lo ve en su cita y recibe el correo', async ({ browser }) => {
  const p = propietarioNuevo('camino')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  const idCita = await citaConfirmadaDeHoy(idMascota, p.direccion)

  const ctxPersonal = await browser.newContext()
  const ctxCliente = await browser.newContext()
  try {
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await expect(personal.getByText(`Consulta general para ${mascota}`)).toBeVisible()

    await personal.getByRole('button', { name: new RegExp(`^Voy en camino.*${mascota}`) }).click()
    await personal.getByRole('radio', { name: /20 min/ }).check()
    await personal.getByRole('button', { name: 'Enviar aviso' }).click()
    await expect(personal.getByRole('status').filter({ hasText: /En camino, llegas hacia las/ })).toBeVisible()

    // El cliente lo ve en su cita…
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)
    await cliente.goto(`/cliente/citas/${idCita}`)
    const aviso = cliente.getByRole('status').filter({ hasText: 'Carlos va en camino' })
    await expect(aviso).toBeVisible()
    await expect(aviso).toContainText(/hacia las|Está por llegar/)

    // …y le llega el correo (Mailpit real).
    const correo = await esperarCorreo(p.correo, /va en camino a tu casa/)
    expect(correo.Text).toContain(mascota)
    expect(correo.Text).toMatch(/Llegada estimada/)
  } finally {
    await ctxPersonal.close()
    await ctxCliente.close()
  }
})

test('el profesional ve la alergia de la mascota sin desplazarse, y «Sin condiciones registradas» cuando no hay', async ({ page }) => {
  const p = propietarioNuevo('alergia')
  const { token } = await clienteActivo(p)
  const conAlergia = nombreMascota()
  const sinNada = nombreMascota()
  const idA = await registrarMascota(token, conAlergia)
  const idB = await registrarMascota(token, sinNada)
  await conCondiciones(idA, 'Alérgico a la penicilina; soplo cardíaco leve')
  const citaA = await citaConfirmadaEn(idA, p.direccion, { fecha: diaFuturo(40), hora: '09:00' })
  const citaB = await citaConfirmadaEn(idB, p.direccion, { fecha: diaFuturo(40), hora: '11:00' })
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()

  await page.goto(`/personal/citas/${citaA}`)
  const alerta = page.getByRole('note', { name: `Salud de ${conAlergia}` }).first()
  await expect(alerta).toContainText('Condiciones médicas')
  await expect(alerta).toContainText('Alérgico a la penicilina')
  await expect(alerta).toBeInViewport() // visible sin hacer scroll

  await page.goto(`/personal/citas/${citaB}`)
  await expect(page.getByRole('note', { name: `Salud de ${sinNada}` }).first()).toContainText('Sin condiciones registradas')
})

test('una visita a +10 días se alcanza en dos toques desde la Agenda (Por confirmar / Próximas)', async ({ page }) => {
  const p = propietarioNuevo('diez')
  const { token } = await clienteActivo(p)
  const mascota = nombreMascota()
  const idMascota = await registrarMascota(token, mascota)
  // Servicio sin veterinario asignado distinto: Carlos (id 1) atiende las consultas; se usa una hora poco frecuente.
  const dia = diaFuturo(10)
  const { idCita } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: dia, hora_inicio: '16:00' })
    .catch(async () => pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(11), hora_inicio: '16:00' }))
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
  // Toque 1: la fila en «Próximas»; toque 2 no hace falta para llegar al detalle: ya es el segundo paso (abrir la agenda + tocar la fila).
  const fila = page.getByRole('link').filter({ hasText: `Consulta general para ${mascota}` })
  await expect(fila.first()).toBeVisible()
  await fila.first().click()
  await expect(page).toHaveURL(new RegExp(`/personal/citas/${idCita}$`))
})

test('«No atendida»: deshabilitada antes de tiempo con la hora; después del tiempo pide la nota y registra', async ({ page }) => {
  const p = propietarioNuevo('ausente')
  const { token } = await clienteActivo(p)
  const futura = nombreMascota()
  const pasada = nombreMascota()
  const idF = await registrarMascota(token, futura)
  const idP = await registrarMascota(token, pasada)
  const citaFutura = await citaConfirmadaEn(idF, p.direccion, { fecha: diaFuturo(3), hora: '09:00' })
  const citaPasada = await citaConfirmadaEn(idP, p.direccion, { minutos: -90 })
  await iniciarSesion(page, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()

  await test.step('antes de tiempo: el botón está deshabilitado y dice desde cuándo', async () => {
    await page.goto(`/personal/citas/${citaFutura}`)
    await expect(page.getByRole('button', { name: 'No atendida' })).toBeDisabled()
    await expect(page.getByText(/No atendida: disponible desde las/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Marcar realizada' })).toBeDisabled()
  })

  await test.step('pasados los 15 minutos: pide llamar al cliente y exige la nota', async () => {
    await page.goto(`/personal/citas/${citaPasada}`)
    await page.getByRole('button', { name: 'No atendida' }).click()
    const dialogo = page.getByRole('dialog', { name: '¿Marcar como no atendida?' })
    await expect(dialogo.getByText(/llama al cliente/)).toBeVisible()
    const confirmar = dialogo.getByRole('button', { name: 'Marcar no atendida' })
    await expect(confirmar).toBeDisabled()
    await dialogo.getByLabel('¿Qué pasó?').fill('Llamé al cliente dos veces y nadie abrió la puerta')
    await confirmar.click()
    await expect(page.getByText('Visita marcada como no atendida').first()).toBeVisible()
  })
})
