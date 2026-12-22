import { expect, test } from '@playwright/test'
import { clienteActivo, registrarMascota } from './support/api'
import { citaConfirmadaDeHoy } from './support/bd'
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
