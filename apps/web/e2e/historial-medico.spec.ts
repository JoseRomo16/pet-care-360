import { expect, test } from '@playwright/test'
import { clienteActivo, diaFuturo, registrarMascota } from './support/api'
import { citaConfirmadaEn, sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// H1 «datos anteriores»: lo que la mascota vivió antes de PetCare, del propietario al veterinario. Spec: apps/api/specs/features/12.

test('del propietario al veterinario: al registrar la mascota agrega lo que ya tiene, el veterinario verifica y el dato queda firmado', async ({ browser }) => {
  const p = propietarioNuevo('historial')
  const mascota = nombreMascota()
  await clienteActivo(p)
  const ctxCliente = await browser.newContext()
  const ctxVet = await browser.newContext()
  try {
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)

    await test.step('registrar la mascota ofrece el paso, y se puede llenar por partes', async () => {
      await cliente.goto('/cliente/mascotas/nueva')
      await cliente.getByLabel('Nombre', { exact: true }).fill(mascota)
      await cliente.getByRole('checkbox', { name: /datos de salud de mi mascota/ }).check()
      await cliente.getByRole('button', { name: 'Registrar mascota' }).click()
      const invitacion = cliente.getByRole('region', { name: `¿${mascota} ya tiene vacunas o toma algo?` })
      await expect(invitacion).toBeVisible()
      await expect(invitacion.getByRole('button', { name: 'Omitir por ahora' })).toBeVisible()

      await invitacion.getByRole('button', { name: 'Agregar vacuna anterior' }).click()
      const vacuna = cliente.getByRole('dialog', { name: 'Agregar vacuna anterior' })
      await vacuna.getByLabel('Vacuna', { exact: true }).selectOption('Vacuna antirrábica')
      await vacuna.getByLabel(`¿Cuándo se la pusieron a ${mascota}?`).selectOption('mes')
      await vacuna.getByLabel('Mes').selectOption('03')
      await vacuna.getByLabel('Año').selectOption(String(new Date().getFullYear() - 1))
      await vacuna.getByRole('button', { name: 'Agregar vacuna' }).click()
      await expect(vacuna).toBeHidden()

      await invitacion.getByRole('button', { name: 'Agregar medicamento que ya toma' }).click()
      const medicamento = cliente.getByRole('dialog', { name: 'Agregar medicamento que ya toma' })
      await medicamento.getByLabel('Medicamento', { exact: true }).fill('Prednisolona')
      await medicamento.getByLabel(/^Cantidad/).fill('media tableta')
      await medicamento.getByLabel(/^Cada cuánto/).fill('en la mañana')
      await medicamento.getByRole('button', { name: 'Agregar medicamento' }).click()
      await expect(medicamento).toBeHidden()

      await invitacion.getByRole('button', { name: 'Agregar alergia o enfermedad' }).click()
      const alergia = cliente.getByRole('dialog', { name: 'Agregar alergia o enfermedad' })
      await alergia.getByLabel('¿A qué tiene alergia?').fill('Penicilina')
      await alergia.getByRole('button', { name: 'Agregar', exact: true }).click()
      await expect(alergia).toBeHidden()

      await invitacion.getByRole('button', { name: 'Listo' }).click()
      await expect(invitacion).toBeHidden()
      await expect(cliente.getByRole('banner').or(cliente.locator('.pc-encabezado')).filter({ hasText: 'Alergias' })).toContainText('Penicilina')
      await expect(cliente.getByRole('region', { name: 'Qué toma ahora' })).toContainText('Prednisolona')
    })

    const idMascota = Number(cliente.url().match(/mascotas\/(\d+)/)![1])

    await test.step('las pestañas se recorren con el teclado y se pueden enlazar', async () => {
      await cliente.getByRole('tab', { name: 'Resumen' }).press('ArrowRight')
      await expect(cliente.getByRole('tab', { name: 'Vacunas' })).toBeFocused()
      await expect(cliente).toHaveURL(new RegExp(`/cliente/mascotas/${idMascota}\\?pestana=vacunas$`))
      await cliente.reload()
      await expect(cliente.getByRole('tab', { name: 'Vacunas' })).toHaveAttribute('aria-selected', 'true')
      const panel = cliente.getByRole('tabpanel')
      await expect(panel).toContainText('Vacuna antirrábica')
      await expect(panel).toContainText(/Aplicada en mar \d{4}/) // no se inventa un día
      await expect(panel).toContainText('Informado por ti')
      await expect(panel.getByRole('button', { name: 'Corregir Vacuna antirrábica' })).toBeVisible()
    })

    await test.step('el veterinario ve alergias y medicamentos, y verifica la vacuna con el carné', async () => {
      const idCita = await citaConfirmadaEn(idMascota, p.direccion, { fecha: diaFuturo(30), hora: '08:30' })
      const vet = await ctxVet.newPage()
      await iniciarSesion(vet, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
      await expect(vet.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
      await vet.goto(`/personal/citas/${idCita}`)
      await expect(vet.getByRole('note', { name: `Salud de ${mascota}` }).first()).toContainText('Alergias: Penicilina')
      const bloque = vet.getByRole('region', { name: 'Antes de atender' })
      await expect(bloque).toContainText('Prednisolona, media tableta, en la mañana')
      await expect(bloque).toContainText('Informado por el propietario')
      await bloque.getByRole('button', { name: 'Verificar Vacuna antirrábica' }).click()
      const dialogo = vet.getByRole('dialog', { name: '¿Los datos coinciden con el carné?' })
      await expect(dialogo).toContainText(/mar \d{4}/)
      await dialogo.getByRole('button', { name: 'Sí, verificar' }).click()
      await expect(dialogo).toBeHidden()
      await expect(bloque.getByRole('heading', { name: 'Vacunas por verificar' })).toHaveCount(0)
      await expect(vet.getByText(/^Verificado por Carlos Martínez el /).first()).toBeVisible()
    })

    await test.step('el propietario ve quién la verificó y ya no puede cambiarla', async () => {
      await cliente.reload()
      const panel = cliente.getByRole('tabpanel')
      await expect(panel).toContainText(/Verificado por Carlos Martínez el \d/)
      await expect(panel.getByRole('button', { name: /^(Corregir|Retirar)/ })).toHaveCount(0)
    })
  } finally {
    await ctxCliente.close()
    await ctxVet.close()
  }
})

test('omitir el paso lo quita; una vacuna sin fecha nunca sale «Al día»; corregir y retirar', async ({ page }) => {
  const p = propietarioNuevo('omitir')
  const mascota = nombreMascota()
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/mascotas/nueva')
  await page.getByLabel('Nombre', { exact: true }).fill(mascota)
  await page.getByRole('checkbox', { name: /datos de salud de mi mascota/ }).check()
  await page.getByRole('button', { name: 'Registrar mascota' }).click()
  await page.getByRole('button', { name: 'Omitir por ahora' }).click()
  await expect(page.getByRole('region', { name: /ya tiene vacunas o toma algo/ })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Vacunas' }).click()
  const panel = page.getByRole('tabpanel')
  await expect(panel).toContainText('Sin vacunas registradas')
  await panel.getByRole('button', { name: 'Agregar vacuna anterior' }).click()
  const alta = page.getByRole('dialog', { name: 'Agregar vacuna anterior' })
  await alta.getByLabel('Vacuna', { exact: true }).selectOption({ label: 'Otra (escribir el nombre)' })
  await alta.getByLabel('Nombre de la vacuna').fill('Bordetella')
  await alta.getByLabel(/¿Cuándo se la pusieron/).selectOption('desconocida')
  await expect(alta).toContainText('no la mostrará «Al día»')
  await alta.getByLabel(/^Próximo refuerzo/).fill(new Date(Date.now() + 300 * 86400000).toISOString().slice(0, 10))
  await alta.getByRole('button', { name: 'Agregar vacuna' }).click()
  await expect(panel).toContainText('Vacuna Bordetella')
  await expect(panel).toContainText('No se sabe cuándo se aplicó')
  await expect(panel.getByText('Sin fecha', { exact: true })).toBeVisible()
  await expect(panel).not.toContainText(/al día/i)

  await panel.getByRole('button', { name: 'Corregir Vacuna Bordetella' }).click()
  const correccion = page.getByRole('dialog', { name: 'Corregir vacuna' })
  await expect(correccion.getByLabel('Nombre de la vacuna')).toHaveValue('Bordetella')
  await correccion.getByLabel(/¿Cuándo se la pusieron/).selectOption('exacta')
  await correccion.getByLabel('Fecha de aplicación').fill(new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10))
  await correccion.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(panel.getByText('Al día', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Historial' }).click()
  await expect(panel.getByRole('listitem').filter({ hasText: 'Vacuna Bordetella' })).toContainText('Informado por ti')
  await expect(panel.getByRole('group', { name: 'Qué mostrar en el historial' })).toHaveCount(0) // un solo tipo: sin filtros

  await page.getByRole('tab', { name: 'Vacunas' }).click()
  await panel.getByRole('button', { name: 'Retirar Vacuna Bordetella' }).click()
  await page.getByRole('dialog', { name: '¿Retirar Vacuna Bordetella?' }).getByRole('button', { name: 'Retirar' }).click()
  await expect(panel).toContainText('Sin vacunas registradas')
})

test('la visita sin confirmar no abre la historia; al confirmarla sí. El estilista ve la alergia y nada más', async ({ browser }) => {
  const p = propietarioNuevo('acceso')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  await sql(`INSERT INTO condicion_mascota (id_mascota, tipo, descripcion, origen) VALUES ($1, 'alergia', 'Champú con avena', 'cliente')`, [idMascota])
  await sql(`INSERT INTO medicamento_mascota (id_mascota, nombre, origen) VALUES ($1, 'Prednisolona', 'cliente')`, [idMascota])
  const programada = await citaConfirmadaEn(idMascota, p.direccion, { fecha: diaFuturo(31), hora: '08:30' })
  await sql(`UPDATE cita SET estado = 'Programada' WHERE id_cita = $1`, [programada])
  const [banio] = await sql<{ id_cita: number }>(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1, 3, 2, $2, '08:30', '09:30', $3, 'Confirmada') RETURNING id_cita`, [idMascota, diaFuturo(32), p.direccion])

  const ctxVet = await browser.newContext()
  const ctxEstilista = await browser.newContext()
  try {
    const vet = await ctxVet.newPage()
    await iniciarSesion(vet, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(vet.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await vet.goto(`/personal/citas/${programada}`)
    // La alergia se ve siempre: es información de seguridad. Lo demás espera a la confirmación.
    await expect(vet.getByRole('note', { name: `Salud de ${mascota}` }).first()).toContainText('Champú con avena')
    await expect(vet.getByText(`Al confirmar la visita verás aquí la historia de salud de ${mascota}.`)).toBeVisible()
    await expect(vet.getByText('Prednisolona')).toHaveCount(0)
    await vet.getByRole('button', { name: 'Confirmar visita' }).click()
    await expect(vet.getByRole('region', { name: 'Antes de atender' })).toContainText('Prednisolona')

    const estilista = await ctxEstilista.newPage()
    await iniciarSesion(estilista, DEMO.estilista.correo, DEMO.estilista.contrasena)
    await expect(estilista.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await estilista.goto(`/personal/citas/${banio.id_cita}`)
    await expect(estilista.getByRole('note', { name: `Salud de ${mascota}` }).first()).toContainText('Champú con avena')
    await expect(estilista.getByText('Prednisolona')).toHaveCount(0)
    await expect(estilista.getByRole('region', { name: 'Antes de atender' })).toHaveCount(0)
  } finally {
    await ctxVet.close()
    await ctxEstilista.close()
  }
})
