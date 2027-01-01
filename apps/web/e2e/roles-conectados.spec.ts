import { expect, test } from '@playwright/test'
import { elegirDia } from './support/calendario'
import { clienteActivo, diaFuturo, pagarCita, registrarMascota, veterinarioActivo } from './support/api'
import { retirarProfesional, sql, ventanaRelativa } from './support/bd'
import { esperarCorreo } from './support/correo'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// QA PR C («roles conectados»): lo que hace cada rol se ve en los otros dos. Cada prueba usa personas, mascotas y días propios.

test('de punta a punta: mascota con alergia → pago → el profesional ve la alergia y confirma → aviso al cliente → atiende y registra → el cliente califica → el administrador lo ve todo en la misma cita', async ({ browser }) => {
  const p = propietarioNuevo('roles')
  const mascota = nombreMascota()
  const alergia = 'Alérgico a la penicilina'
  const { token } = await clienteActivo(p)
  const ctxCliente = await browser.newContext()
  const ctxPersonal = await browser.newContext()
  const ctxAdmin = await browser.newContext()
  try {
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)

    // 1 · El cliente registra su mascota con una alergia.
    await cliente.goto('/cliente/mascotas/nueva')
    await cliente.getByLabel('Nombre', { exact: true }).fill(mascota)
    await cliente.getByLabel('Condiciones médicas').fill(alergia)
    await cliente.getByRole('checkbox', { name: /Autorizo el tratamiento de los datos de salud de mi mascota/ }).check()
    await cliente.getByRole('button', { name: 'Registrar mascota' }).click()
    await expect(cliente.getByRole('heading', { level: 1, name: mascota })).toBeVisible()
    const [{ id_mascota: idMascota }] = await sql<{ id_mascota: number }>('SELECT id_mascota FROM mascota WHERE nombre = $1', [mascota])

    // 2 · Paga la atención con Carlos (el único veterinario): la visita queda «Programada» y el comprobante lo dice con su nombre.
    const { idCita, referencia } = await pagarCita(token, {
      id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(61), hora_inicio: '09:00',
    })
    await cliente.goto(`/cliente/pagos/${referencia}`)
    await expect(cliente.getByRole('heading', { level: 1, name: 'Pago recibido: tu cita está programada' })).toBeVisible()
    await expect(cliente.getByText(/te avisaremos cuando Carlos la confirme/)).toBeVisible()

    // 3 · El profesional ve la alergia (antes de tocar nada) y confirma.
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await personal.goto(`/personal/citas/${idCita}`)
    await expect(personal.getByRole('heading', { level: 1, name: 'Consulta general' })).toBeVisible()
    const alerta = personal.getByRole('note', { name: `Salud de ${mascota}` }).first()
    await expect(alerta).toContainText('Condiciones médicas')
    await expect(alerta).toContainText(alergia)
    await expect(alerta).toBeInViewport() // visible sin hacer scroll
    await personal.getByRole('button', { name: 'Confirmar visita' }).click()
    await expect(personal.getByText('Visita confirmada', { exact: true })).toBeVisible()

    // 4 · El cliente recibe el aviso (correo) y su cita aparece confirmada.
    const confirmacion = await esperarCorreo(p.correo, /Carlos confirmó tu visita/)
    expect(confirmacion.Text).toContain(mascota)
    expect(confirmacion.Text).toContain(`/cliente/citas/${idCita}`)
    await cliente.goto(`/cliente/citas/${idCita}`)
    await expect(cliente.getByText('Confirmada').first()).toBeVisible()

    // 5 · Llega la hora: el profesional atiende y registra lo que hizo.
    await sql(
      `UPDATE cita c SET fecha = v.fecha, hora_inicio = v.ini, hora_fin = v.fin
         FROM (${ventanaRelativa("(now() AT TIME ZONE 'America/Bogota')", '$2')}) v WHERE c.id_cita = $1`, [idCita, '-10'])
    await personal.reload()
    const realizada = personal.getByRole('button', { name: 'Marcar realizada' })
    await expect(realizada).toBeEnabled()
    await realizada.click()
    await personal.getByRole('button', { name: 'Sí, marcar realizada' }).click()
    const dialogo = personal.getByRole('dialog', { name: `Tratamiento de ${mascota}` })
    await expect(dialogo).toBeVisible()
    await dialogo.getByRole('navigation', { name: 'Pasos de la atención' }).getByRole('button', { name: 'Tratamiento' }).click()
    await dialogo.getByLabel('Descripción').fill('Revisión completa. Se evitó la penicilina por la alergia.')
    await dialogo.getByRole('button', { name: 'Guardar tratamiento' }).click()
    await expect(personal.getByText('Tratamiento registrado', { exact: true }).first()).toBeVisible()

    // 6 · El cliente recibe el cierre y califica.
    const cierre = await esperarCorreo(p.correo, new RegExp(`Terminó la visita de ${mascota}`))
    expect(cierre.Text).toContain(`/cliente/citas/${idCita}`)
    await cliente.goto(`/cliente/citas/${idCita}`)
    await expect(cliente.getByRole('heading', { name: 'Califica la atención' })).toBeVisible()
    // El input de la estrella es transparente y el <svg> recibe el clic (que llega al <label>): se fuerza para no depender del puntero.
    await cliente.getByRole('radio', { name: /^5 de 5/ }).check({ force: true })
    await cliente.getByLabel('Comentario').fill('Muy atento con mi perro')
    await cliente.getByRole('button', { name: 'Enviar calificación' }).click()
    await expect(cliente.getByText('Gracias, calificación enviada')).toBeVisible()

    // 7 · El administrador ve en la MISMA cita al profesional, el pago y la calificación; y en la lista, al cliente.
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto(`/admin/citas/${idCita}`)
    await expect(admin.getByRole('heading', { level: 1, name: 'Consulta general' })).toBeVisible()
    const resumen = admin.getByRole('region', { name: 'Profesional, cobro y calificación' })
    await expect(resumen).toContainText('Carlos')
    await expect(resumen).toContainText('Médico veterinario')
    await expect(resumen).toContainText(referencia)
    await expect(resumen).toContainText('Tarjeta')
    await expect(resumen.getByRole('img', { name: '5 de 5 estrellas' })).toBeVisible()
    await expect(resumen).toContainText('Muy atento con mi perro')
    await admin.goto('/admin/citas')
    const fila = admin.getByRole('row').filter({ hasText: mascota })
    await expect(fila).toContainText(`${p.nombres} ${p.apellidos}`)
  } finally {
    await ctxCliente.close(); await ctxPersonal.close(); await ctxAdmin.close()
  }
})

test('«No puedo atenderla»: el profesional avisa con un motivo, el administrador lo ve y pasa la visita a otro profesional, que la recibe', async ({ browser }) => {
  const p = propietarioNuevo('relevo')
  const nuevo = propietarioNuevo('vetnuevo')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  const { idCita } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(63), hora_inicio: '10:00' })
  const idNuevo = await veterinarioActivo(nuevo)
  const ctxPersonal = await browser.newContext()
  const ctxAdmin = await browser.newContext()
  const ctxNuevo = await browser.newContext()
  try {
    // El profesional avisa que no puede, con un motivo obligatorio.
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    await personal.goto(`/personal/citas/${idCita}`)
    await personal.getByRole('button', { name: 'No puedo atenderla' }).click()
    const dialogo = personal.getByRole('dialog', { name: 'No puedo atender esta visita' })
    await expect(dialogo).toBeVisible()
    const enviar = dialogo.getByRole('button', { name: 'Avisar a la administración' })
    await expect(enviar).toBeDisabled()
    await dialogo.getByLabel('¿Por qué no puedes atenderla?').fill('Tengo una urgencia familiar ese día')
    await enviar.click()
    await expect(personal.getByText('Avisamos a la administración', { exact: true })).toBeVisible()
    await expect(personal.getByText('Avisaste que no puedes atenderla.')).toBeVisible()
    await expect(personal.getByRole('button', { name: 'No puedo atenderla' })).toHaveCount(0)

    // El cliente NO recibe ningún aviso todavía.
    const aClientes = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM notificacion_enviada ne JOIN usuario u ON u.id_usuario = ne.id_usuario WHERE u.correo = $1 AND ne.tipo = 'cita_cancelada'`, [p.correo])
    expect(aClientes[0].n).toBe(0)

    // El administrador lo ve en la lista y en la cita, y elige a quién pasarla.
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto('/admin/citas')
    await expect(admin.getByRole('row').filter({ hasText: mascota })).toContainText('Avisó que no puede')
    await admin.goto(`/admin/citas/${idCita}`)
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toBeVisible()
    await expect(admin.getByText('Tengo una urgencia familiar ese día')).toBeVisible()
    await admin.getByRole('button', { name: 'Cambiar profesional' }).click()
    const cambio = admin.getByRole('dialog', { name: 'Cambiar profesional' })
    await expect(cambio.getByRole('button', { name: 'Cambiar profesional' })).toBeDisabled()
    await cambio.getByLabel('Nuevo profesional').selectOption({ label: `${nuevo.nombres} ${nuevo.apellidos} · Médico veterinario` })
    await cambio.getByRole('button', { name: 'Cambiar profesional' }).click()
    await expect(admin.getByText('Profesional cambiado', { exact: true })).toBeVisible()
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toHaveCount(0)
    await expect(admin.getByRole('region', { name: 'Profesional, cobro y calificación' })).toContainText(`${nuevo.nombres} ${nuevo.apellidos}`)

    // Los tres reciben su aviso: el cliente (cambia quién llega a su casa) y el nuevo profesional.
    const aviso = await esperarCorreo(p.correo, /Cambió tu profesional/)
    expect(aviso.Text).toContain(nuevo.nombres)
    await esperarCorreo(nuevo.correo, /Nueva cita asignada/)

    // El nuevo profesional la ve en su agenda, por confirmar; Carlos ya no.
    const otro = await ctxNuevo.newPage()
    await iniciarSesion(otro, nuevo.correo, nuevo.contrasena)
    await expect(otro).toHaveURL(/\/personal$/)
    await otro.goto(`/personal/citas/${idCita}`)
    await expect(otro.getByRole('button', { name: 'Confirmar visita' })).toBeVisible()
    await personal.goto(`/personal/citas/${idCita}`)
    await expect(personal.getByRole('heading', { level: 1, name: 'Visita no encontrada' })).toBeVisible()
  } finally {
    await retirarProfesional(idNuevo)
    await ctxPersonal.close(); await ctxAdmin.close(); await ctxNuevo.close()
  }
})

test('con la visita ya empezada no se ofrece «No puedo atenderla» al profesional ni «Cambiar profesional» al administrador', async ({ browser }) => {
  const p = propietarioNuevo('yaempezo')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  const { idCita } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(65), hora_inicio: '11:00' })
  const ctxPersonal = await browser.newContext()
  const ctxAdmin = await browser.newContext()
  try {
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)

    // Antes de la hora, los dos botones están.
    await personal.goto(`/personal/citas/${idCita}`)
    await expect(personal.getByRole('button', { name: 'Confirmar visita' })).toBeVisible()
    await expect(personal.getByRole('button', { name: 'No puedo atenderla' })).toBeVisible()
    await admin.goto(`/admin/citas/${idCita}`)
    await expect(admin.getByRole('heading', { level: 1, name: 'Consulta general' })).toBeVisible()
    await expect(admin.getByRole('button', { name: 'Cambiar profesional' })).toBeVisible()

    // Llega la hora y la visita empezó hace 10 minutos: la acción sigue siendo confirmar, pero ya no declinar ni reasignar.
    await sql(
      `UPDATE cita c SET fecha = v.fecha, hora_inicio = v.ini, hora_fin = v.fin
         FROM (${ventanaRelativa("(now() AT TIME ZONE 'America/Bogota')", '$2')}) v WHERE c.id_cita = $1`, [idCita, '-10'])
    await personal.reload()
    await expect(personal.getByRole('button', { name: 'Confirmar visita' })).toBeVisible()
    await expect(personal.getByRole('button', { name: 'No puedo atenderla' })).toHaveCount(0)
    await expect(personal.getByRole('heading', { name: '¿No puedes atender esta visita?' })).toHaveCount(0)
    await admin.reload()
    await expect(admin.getByRole('heading', { level: 1, name: 'Consulta general' })).toBeVisible()
    await expect(admin.getByRole('button', { name: 'Cambiar profesional' })).toHaveCount(0)
    await expect(admin.getByRole('button', { name: 'Cancelar cita' })).toBeVisible() // el resto de la gestión sigue

    // Si el aviso ya existía, la administración lo ve y el texto no la manda a un botón que ya no está.
    await sql(`UPDATE cita SET no_puede_motivo = 'Aviso de prueba', no_puede_en = now() WHERE id_cita = $1`, [idCita])
    await admin.reload()
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toBeVisible()
    await expect(admin.getByText(/ya no se puede cambiar de profesional/)).toBeVisible()
    await expect(admin.getByRole('button', { name: 'Cambiar profesional' })).toHaveCount(0)
  } finally {
    await ctxPersonal.close(); await ctxAdmin.close()
  }
})

test('un aviso «No puedo atenderla» en una visita ya Confirmada se retira: «Sí puedo atenderla» (profesional) y «Retirar aviso» (administración), sin cambiar el estado', async ({ browser }) => {
  const p = propietarioNuevo('retiraaviso')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  const { idCita } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(67), hora_inicio: '14:00' })
  const ctxPersonal = await browser.newContext()
  const ctxAdmin = await browser.newContext()
  try {
    const personal = await ctxPersonal.newPage()
    await iniciarSesion(personal, DEMO.veterinario.correo, DEMO.veterinario.contrasena)
    await expect(personal.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)

    // El profesional confirma y después avisa que no puede: la visita queda Confirmada con el aviso (antes no había salida).
    await personal.goto(`/personal/citas/${idCita}`)
    await personal.getByRole('button', { name: 'Confirmar visita' }).click()
    await expect(personal.getByText('Visita confirmada', { exact: true })).toBeVisible()
    const avisarQueNoPuede = async (motivo: string) => {
      await personal.getByRole('button', { name: 'No puedo atenderla' }).click()
      const dialogo = personal.getByRole('dialog', { name: 'No puedo atender esta visita' })
      await dialogo.getByLabel('¿Por qué no puedes atenderla?').fill(motivo)
      await dialogo.getByRole('button', { name: 'Avisar a la administración' }).click()
      await expect(personal.getByText('Avisaste que no puedes atenderla.')).toBeVisible()
    }
    await avisarQueNoPuede('Se me cruzó otra visita ese día')
    // Con la visita Confirmada no hay nada que confirmar: el texto manda al botón nuevo, y el botón está.
    await expect(personal.getByRole('button', { name: 'Confirmar visita' })).toHaveCount(0)
    await expect(personal.getByText(/pulsa «Sí puedo atenderla»: la visita sigue confirmada/)).toBeVisible()
    await expect(personal.getByText(/confírmala y se retira el aviso/)).toHaveCount(0)

    // «Sí puedo atenderla»: el aviso desaparece, la visita sigue Confirmada y vuelve a poder avisar.
    await personal.getByRole('button', { name: 'Sí puedo atenderla' }).click()
    await expect(personal.getByText('Listo: sigues a cargo de la visita', { exact: true })).toBeVisible()
    await expect(personal.getByText('Avisaste que no puedes atenderla.')).toHaveCount(0)
    await expect(personal.getByRole('button', { name: 'Sí puedo atenderla' })).toHaveCount(0)
    await expect(personal.getByRole('button', { name: 'Más opciones' })).toBeVisible()
    await personal.getByRole('button', { name: 'Más opciones' }).click()
    await expect(personal.getByRole('button', { name: 'Marcar realizada' })).toBeVisible() // sigue Confirmada
    await personal.keyboard.press('Escape')
    await expect(personal.getByRole('button', { name: 'No puedo atenderla' })).toBeVisible()
    expect((await sql<{ estado: string; no_puede_en: string | null }>('SELECT estado, no_puede_en FROM cita WHERE id_cita = $1', [idCita]))[0])
      .toMatchObject({ estado: 'Confirmada', no_puede_en: null })

    // Un aviso posterior vuelve a llegar a la administración, que ahora lo retira ella.
    await avisarQueNoPuede('Ahora sí es seguro: no puedo')
    await admin.goto(`/admin/citas/${idCita}`)
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toBeVisible()
    await expect(admin.getByText('Ahora sí es seguro: no puedo')).toBeVisible()
    await expect(admin.getByText(/retira el aviso: la cita sigue confirmada/)).toBeVisible()
    await admin.getByRole('button', { name: 'Retirar aviso' }).click()
    await expect(admin.getByText('Aviso retirado', { exact: true })).toBeVisible()
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toHaveCount(0)
    await expect(admin.getByRole('button', { name: 'Retirar aviso' })).toHaveCount(0)
    await expect(admin.getByRole('button', { name: 'Cambiar profesional' })).toBeVisible() // la cita sigue abierta y a nombre de Carlos
    await personal.reload()
    await expect(personal.getByText('Avisaste que no puedes atenderla.')).toHaveCount(0)
    await personal.getByRole('button', { name: 'Más opciones' }).click()
    await expect(personal.getByRole('button', { name: 'Marcar realizada' })).toBeVisible()
    await personal.keyboard.press('Escape')

    // Con la visita ya empezada y un aviso vigente, ni el profesional ni la administración ven el botón de retirarlo.
    await personal.getByRole('button', { name: 'No puedo atenderla' }).click()
    const dialogo = personal.getByRole('dialog', { name: 'No puedo atender esta visita' })
    await dialogo.getByLabel('¿Por qué no puedes atenderla?').fill('Aviso antes de que empiece')
    await dialogo.getByRole('button', { name: 'Avisar a la administración' }).click()
    await expect(personal.getByRole('button', { name: 'Sí puedo atenderla' })).toBeVisible()
    await sql(
      `UPDATE cita c SET fecha = v.fecha, hora_inicio = v.ini, hora_fin = v.fin
         FROM (${ventanaRelativa("(now() AT TIME ZONE 'America/Bogota')", '$2')}) v WHERE c.id_cita = $1`, [idCita, '-10'])
    await personal.reload()
    await expect(personal.getByText('Avisaste que no puedes atenderla.')).toBeVisible()
    await expect(personal.getByText(/ya no se puede retirar el aviso desde la app/)).toBeVisible()
    await expect(personal.getByRole('button', { name: 'Sí puedo atenderla' })).toHaveCount(0)
    await admin.reload()
    await expect(admin.getByText(/avisó que no puede atender esta visita/)).toBeVisible()
    await expect(admin.getByText(/ya no se puede cambiar de profesional ni retirar el aviso/)).toBeVisible()
    await expect(admin.getByRole('button', { name: 'Retirar aviso' })).toHaveCount(0)
  } finally {
    await ctxPersonal.close(); await ctxAdmin.close()
  }
})

test('el administrador agenda una cita desde «Nueva cita» (busca la mascota, elige servicio y hora) y el cliente la ve; sin cobro registrado', async ({ browser }) => {
  const p = propietarioNuevo('admincita')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  const ctxAdmin = await browser.newContext()
  const ctxCliente = await browser.newContext()
  try {
    const admin = await ctxAdmin.newPage()
    await iniciarSesion(admin, DEMO.admin.correo, DEMO.admin.contrasena)
    await expect(admin).toHaveURL(/\/admin$/)
    await admin.goto('/admin/citas')
    await admin.getByRole('link', { name: 'Nueva cita' }).click()
    await expect(admin.getByRole('heading', { level: 1, name: 'Nueva cita' })).toBeVisible()

    // 1 · Busca por el nombre de la mascota (mínimo 2 letras) y la elige.
    const buscar = admin.getByRole('button', { name: 'Buscar' })
    await admin.getByLabel('Nombre de la mascota, del propietario o su correo').fill('x')
    await expect(buscar).toBeDisabled()
    await admin.getByLabel('Nombre de la mascota, del propietario o su correo').fill(mascota)
    await buscar.click()
    const encontradas = admin.getByRole('group', { name: 'Mascotas encontradas' })
    await expect(encontradas).toContainText(`${p.nombres} ${p.apellidos}`)
    await encontradas.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()

    // 2 · Servicio y 3 · día/hora: un día lejano y la última hora, lejos de lo que usan otras pruebas.
    await admin.getByRole('group', { name: 'Servicio' }).getByRole('button', { name: /^Desparasitación/ }).click()
    const horas = await elegirDia(admin, { desde: 9 })
    await horas.last().click()

    // 4 · Confirma: queda registrada sin cobro y el detalle lo dice.
    await expect(admin.getByRole('heading', { name: 'Confirma' })).toBeVisible()
    await admin.getByRole('button', { name: 'Programar cita' }).click()
    await expect(admin).toHaveURL(/\/admin\/citas\/\d+$/)
    await expect(admin.getByRole('heading', { level: 1, name: 'Desparasitación' })).toBeVisible()
    await expect(admin.getByRole('region', { name: 'Profesional, cobro y calificación' })).toContainText('Sin cobro registrado')

    // El cliente la ve en «Mis citas».
    const cliente = await ctxCliente.newPage()
    await iniciarSesion(cliente, p.correo, p.contrasena)
    await expect(cliente).toHaveURL(/\/cliente$/)
    await cliente.goto('/cliente/citas')
    await expect(cliente.getByRole('link').filter({ hasText: mascota }).filter({ hasText: 'Desparasitación' })).toBeVisible()
  } finally {
    await ctxAdmin.close(); await ctxCliente.close()
  }
})
