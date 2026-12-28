import { expect, test } from '@playwright/test'
import { clienteActivo, comprarPlan, registrarMascota } from './support/api'
import { citaConfirmadaEn } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

test('primera mascota con autorización de salud, cita agendada de punta a punta y visible en Citas', async ({ page }, info) => {
  const movil = info.project.name === 'movil'
  const p = propietarioNuevo('cliente')
  const mascota = nombreMascota()
  await clienteActivo(p)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await test.step('la primera mascota exige la autorización de datos de salud', async () => {
    await page.goto('/cliente/mascotas/nueva')
    await page.getByLabel('Nombre', { exact: true }).fill(mascota)
    const autorizo = page.getByRole('checkbox', { name: /Autorizo el tratamiento de los datos de salud de mi mascota/ })
    await expect(autorizo).not.toBeChecked()
    await page.getByRole('button', { name: 'Registrar mascota' }).click()
    await expect(autorizo).toHaveAccessibleDescription(/Necesitamos tu autorización para registrar a tu mascota/)
    await autorizo.check()
    await page.getByRole('button', { name: 'Registrar mascota' }).click()
    await expect(page.getByRole('heading', { level: 1, name: mascota })).toBeVisible()
  })

  await test.step('la segunda mascota ya no vuelve a pedirla', async () => {
    await page.goto('/cliente/mascotas/nueva')
    await expect(page.getByRole('button', { name: 'Registrar mascota' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /datos de salud de mi mascota/ })).toHaveCount(0)
  })

  // Servicios y personal distintos por proyecto: el escritorio y el móvil corren en paralelo y no deben competir por el mismo horario.
  const servicio = movil ? 'Consulta general' : 'Baño y peluquería'
  await test.step('sin plan: paga solo esta atención con la pasarela simulada y la cita queda programada (la confirma el profesional)', async () => {
    await page.goto('/cliente/agendar')
    await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
    await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
    const horas = page.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
    // La cita se agenda con días de margen (no «hoy»): la API solo deja reprogramar con 2 h de anticipación, y el paso
    // siguiente reprograma. Se salta un día sin horarios (festivo) probando el siguiente.
    const dias = page.getByRole('group', { name: 'Día de la cita' }).getByRole('button')
    for (const d of [2, 3, 4, 5, 6]) {
      await dias.nth(d).click()
      await expect(page.getByRole('group', { name: 'Hora de inicio' }).or(page.locator('.pc-alerta--aviso'))).toBeVisible()
      if (await horas.count() > 0) break
    }
    await expect(horas.first()).toBeVisible()
    await (movil ? horas.last() : horas.first()).click()
    await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible()
    // Sin plan solo hay una forma de cubrirla: pagarla. Se invita al plan que la incluye.
    await expect(page.getByRole('radio', { name: /Pagar solo esta atención/ })).toBeChecked()
    await expect(page.getByRole('radio', { name: /Usar mi plan/ })).toHaveCount(0)
    await expect(page.getByText(/cada .* te saldría en ≈/)).toBeVisible()
    await page.getByRole('button', { name: /^Continuar al pago/ }).click()
    await expect(page).toHaveURL(/\/cliente\/pagos\/[\w-]+/)
    await expect(page.getByRole('heading', { level: 1, name: 'Estamos confirmando tu pago' })).toBeVisible()
    // Con el pago confirmado la cita queda «Programada» y la confirma el profesional: no se promete otra cosa.
    await expect(page.getByText(/tu cita quedará programada y te avisaremos cuando .* la confirme/)).toBeVisible()
    await expect(page.getByText(/confirmaremos la cita/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Simular pago aprobado' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pago recibido: tu cita está programada' })).toBeVisible()
    await page.getByRole('link', { name: 'Ver mi cita' }).click()
    await expect(page).toHaveURL(/\/cliente\/citas\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: servicio })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Pago de la atención' })).toBeVisible()
  })

  await test.step('la cita aparece en «Mis citas» como programada', async () => {
    await page.goto('/cliente/citas')
    await expect(page.getByRole('heading', { level: 1, name: 'Mis citas' })).toBeVisible()
    const fila = page.getByRole('link').filter({ hasText: mascota }).filter({ hasText: servicio })
    await expect(fila).toBeVisible()
    await expect(fila).toContainText('Programada')
  })

  await test.step('la reprograma a otro día desde el detalle', async () => {
    await page.getByRole('link').filter({ hasText: mascota }).filter({ hasText: servicio }).click()
    await expect(page).toHaveURL(/\/cliente\/citas\/\d+$/)
    await page.getByRole('button', { name: 'Reprogramar' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Reprogramar cita' })
    await expect(dialogo).toBeVisible()
    await dialogo.getByRole('group', { name: 'Día de la cita' }).getByRole('button').nth(3).click()
    const horas = dialogo.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
    await expect(horas.first()).toBeVisible()
    await horas.first().click()
    await expect(dialogo.getByText(/Nuevo horario:/)).toBeVisible()
    await dialogo.getByRole('button', { name: 'Confirmar nuevo horario' }).click()
    await expect(dialogo).toBeHidden()
    // El aviso aparece en el toast y en la región viva de lectores de pantalla: basta con el primero.
    await expect(page.getByText('Cita reprogramada').first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: servicio })).toBeVisible()
  })
})

test('plan de bienestar: pago con la pasarela simulada hasta quedar activo', async ({ page }) => {
  const p = propietarioNuevo('plan')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await page.goto('/cliente/planes')
  await page.getByRole('link', { name: 'Elegir Plan Básico', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan Básico' })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(`^${mascota}`) })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Tarjeta/ }).click()
  await page.getByRole('button', { name: /^Pagar/ }).click()

  await expect(page).toHaveURL(/\/cliente\/pagos\/[\w-]+/)
  await expect(page.getByRole('heading', { level: 1, name: 'Estamos confirmando tu pago' })).toBeVisible()
  // El plan NO se activa solo por llegar a esta pantalla: hace falta la confirmación (aquí, el simulador del webhook).
  await page.getByRole('button', { name: 'Simular pago aprobado' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan activado' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Comprobante de pago' })).toBeVisible()

  await page.goto('/cliente/planes')
  await expect(page.getByRole('heading', { name: 'Tus planes' })).toBeVisible()
  await expect(page.getByText(`Plan Básico para ${mascota}`)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Historial de pagos' })).toBeVisible()
})

test('plan: se compra, se usa al agendar (consume un uso) y se muestra lo que queda', async ({ page }, info) => {
  const movil = info.project.name === 'movil'
  const p = propietarioNuevo('usoplan')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  await comprarPlan(token, idMascota, 1)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  // Escritorio y móvil corren a la vez: servicios y días distintos para no competir por el mismo horario.
  const servicio = movil ? 'Consulta general' : 'Baño y peluquería'
  await test.step('Agendar ofrece el plan como opción seleccionada, con lo que queda', async () => {
    await page.goto('/cliente/agendar')
    await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
    await page.getByRole('button', { name: new RegExp(`^${servicio}`) }).click()
    // Un día cercano puede ser festivo (sin horarios): se avanza hasta el primero con horas libres.
    const horas = page.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
    const dias = page.getByRole('group', { name: 'Día de la cita' }).getByRole('button')
    for (let i = movil ? 7 : 6; i < 20; i += 1) {
      await dias.nth(i).click()
      if (await horas.first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) break
    }
    await expect(horas.first()).toBeVisible()
    await horas.nth(movil ? 2 : 1).click()
    const usar = page.getByRole('radio', { name: /Usar mi plan Plan Básico/ })
    await expect(usar).toBeChecked()
    await expect(page.getByText(/Te quedan 1 de 1/)).toBeVisible()
    await expect(page.getByRole('radio', { name: /Pagar solo esta atención/ })).not.toBeChecked()
    await page.getByRole('button', { name: 'Confirmar cita con mi plan' }).click()
    await expect(page).toHaveURL(/\/cliente\/citas\/\d+$/)
    await expect(page.getByRole('heading', { name: 'Cubierta por tu plan' })).toBeVisible()
  })

  await test.step('Planes muestra el uso consumido y el ahorro', async () => {
    await page.goto('/cliente/planes')
    await expect(page.getByText(`Plan Básico para ${mascota}`)).toBeVisible()
    await expect(page.getByText(new RegExp(`${servicio}: 1 de 1 usada`))).toBeVisible()
    await expect(page.getByText('Ahorras $ 20.000 (18 %)').first()).toBeVisible()
  })
})

test('el cliente no puede cancelar ni reprogramar dentro de las 2 horas previas: la app dice hasta cuándo pudo hacerlo', async ({ page }) => {
  const p = propietarioNuevo('tarde')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)
  const idCita = await citaConfirmadaEn(idMascota, p.direccion, { minutos: 45 })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto(`/cliente/citas/${idCita}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Consulta general' })).toBeVisible()
  await expect(page.getByText(/Puedes cancelar o reprogramar hasta/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancelar cita' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reprogramar' })).toHaveCount(0)
})

test('Agendar: un texto demasiado largo en Indicaciones conserva lo escrito y explica el error en español', async ({ page }) => {
  const p = propietarioNuevo('largo')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  await registrarMascota(token, mascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/cliente/agendar')
  await page.getByRole('button', { name: new RegExp(`^${mascota}`) }).click()
  await page.getByRole('button', { name: /^Consulta general/ }).click()
  const horas = page.getByRole('group', { name: 'Hora de inicio' }).locator('button:not([disabled])')
  const dias = page.getByRole('group', { name: 'Día de la cita' }).getByRole('button')
  for (let i = 9; i < 20; i += 1) {
    await dias.nth(i).click()
    await expect(page.getByRole('group', { name: 'Hora de inicio' }).or(page.locator('.pc-alerta--aviso'))).toBeVisible()
    if (await horas.count() > 0) break
  }
  await horas.first().click()
  await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible()
  const largo = 'Timbre dañado, golpear la reja. '.repeat(12) // 384 caracteres
  const campo = page.getByLabel(/Indicaciones para el profesional/)
  // El navegador ya limita a 255; se quita el tope para comprobar también lo que responde la API (otro cliente, pegado, etc.).
  await campo.evaluate((el) => el.removeAttribute('maxlength'))
  await campo.fill(largo)
  await page.getByRole('button', { name: /^Continuar al pago/ }).click()
  const alerta = page.getByRole('alert').filter({ hasText: /Indicaciones/ })
  await expect(alerta).toBeVisible()
  await expect(alerta).toContainText(/255/)
  await expect(campo).toHaveValue(largo) // no se pierde lo escrito
  await expect(page.getByRole('heading', { name: 'Confirma los detalles' })).toBeVisible() // sigue en el mismo paso
})
