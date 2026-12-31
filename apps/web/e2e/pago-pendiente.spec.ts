import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, diaFuturo, iniciarCompraPlan, registrarMascota, reservarSinPagar } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { iniciarSesion } from './support/sesion'

// «Ir a pagar»: una compra que se dejó sin terminar se retoma con su MISMO pago. La API de pruebas usa la pasarela simulada;
// para ver la pantalla de Wompi (botón «Continuar al pago») se cambia el proveedor solo en lo que recibe el navegador, y la
// pasarela se sustituye por una página vacía: nunca se llama a Wompi.

/** El navegador ve el pago como de Wompi y el checkout apunta a una página falsa de Wompi. */
async function comoSiFueraWompi(page: Page, referencia: string) {
  await page.route(new RegExp(`/api/v1/pagos/${referencia}(\\?.*)?$`), async (route) => {
    const r = await route.fetch()
    await route.fulfill({ response: r, json: { ...(await r.json()), proveedor: 'wompi' } })
  })
  await page.route(`**/api/v1/pagos/${referencia}/checkout`, (route) => route.fulfill({
    json: {
      pago: { referencia },
      checkout: { proveedor: 'wompi', url: 'https://checkout.wompi.co/p/', metodo: 'GET', params: { reference: referencia, currency: 'COP' } },
    },
  }))
  await page.route('https://checkout.wompi.co/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Wompi (simulado)</h1>' }))
}

test('cita sin pagar: «Ir a pagar» lleva a «Tu pago está pendiente» y «Continuar al pago» abre la pasarela con el mismo pago', async ({ page }) => {
  const p = propietarioNuevo('retoma')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, nombreMascota())
  const { idCita, referencia } = await reservarSinPagar(token, {
    id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(90), hora_inicio: '09:00', observaciones: 'Portón verde',
  })
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await comoSiFueraWompi(page, referencia)

  await test.step('el aviso de la cita dice que quedará programada y lo confirma el profesional, con la hora límite', async () => {
    await page.goto(`/cliente/citas/${idCita}`)
    const aviso = page.locator('.pc-alerta--aviso', { hasText: 'Tu horario está apartado, falta el pago' })
    await expect(aviso).toContainText('Cuando se apruebe el pago, tu cita quedará programada y el profesional la confirmará.')
    await expect(aviso).toContainText(/Tienes hasta las \d{1,2}:\d{2}\s[ap]\.\sm\. para pagar/)
    await expect(aviso).not.toContainText('se confirma cuando se aprueba el pago')
    await expect(aviso).not.toContainText('..')
    await aviso.getByRole('link', { name: 'Ir a pagar' }).click()
  })

  await test.step('sin transacción no dice «Estamos confirmando»: dice que está pendiente, con la hora límite y sin doble punto', async () => {
    await expect(page).toHaveURL(new RegExp(`/cliente/pagos/${referencia}$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Tu pago está pendiente' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago' })).toHaveCount(0)
    const texto = page.locator('.pc-comprobante .pc-texto')
    await expect(texto).toContainText(/Tienes hasta las \d{1,2}:\d{2}\s[ap]\.\sm\. para completar el pago/)
    await expect(texto).toContainText(/tu cita quedará programada y te avisaremos cuando .* la confirme/)
    expect(await texto.innerText()).not.toContain('..')
  })

  await test.step('«Continuar al pago» abre la pasarela con la referencia de este mismo pago', async () => {
    await page.getByRole('button', { name: 'Continuar al pago' }).click()
    await expect(page).toHaveURL(new RegExp(`^https://checkout\\.wompi\\.co/p/\\?.*reference=${referencia}`))
  })

  await test.step('al volver de la pasarela con el id de la transacción sí dice «Estamos confirmando» y no ofrece pagar de nuevo', async () => {
    await page.goto(`/cliente/pagos/${referencia}?id=tx-de-prueba&env=test`)
    await expect(page.getByRole('heading', { level: 1, name: 'Estamos confirmando tu pago' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuar al pago' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Actualizar estado' })).toBeVisible()
  })
})

test('pago de cita vencido: lo explica, ofrece otro horario, y la cita cancelada conserva las indicaciones y no marca «Programada»', async ({ page }) => {
  const p = propietarioNuevo('vencida')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, nombreMascota())
  const { idCita, referencia } = await reservarSinPagar(token, {
    id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(91), hora_inicio: '09:00', observaciones: 'Portón verde, timbre dos veces',
  })
  await sql(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [referencia])
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)

  await page.goto(`/cliente/pagos/${referencia}`)
  await expect(page.getByRole('heading', { level: 1, name: 'El pago venció' })).toBeVisible()
  await expect(page.getByText(/El plazo para pagar terminó a las \d{1,2}:\d{2}\s[ap]\.\sm\. y el horario se liberó/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Elegir otro horario' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continuar al pago' })).toHaveCount(0)

  await page.goto(`/cliente/citas/${idCita}`)
  await expect(page.getByText('Indicaciones: Portón verde, timbre dos veces')).toBeVisible() // lo que escribió el cliente sigue ahí
  await expect(page.getByText('Pago rechazado: horario liberado')).toHaveCount(0)
  await expect(page.getByText('Motivo: Pago no completado a tiempo: horario liberado.')).toBeVisible() // el motivo, aparte
  const progreso = page.getByRole('list', { name: 'Estado de la cita' })
  await expect(progreso).toContainText('Cancelada')
  await expect(progreso).not.toContainText('Programada') // nunca se programó
})

test('plan sin pagar: «Tu pago está pendiente» con «Continuar al pago»; vencido: lo explica y ofrece volver al plan', async ({ page }) => {
  const p = propietarioNuevo('planpend')
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, nombreMascota())
  const referencia = await iniciarCompraPlan(token, idMascota)
  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await comoSiFueraWompi(page, referencia)

  await page.goto(`/cliente/pagos/${referencia}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Tu pago está pendiente' })).toBeVisible()
  await expect(page.getByText(/Todavía no has pagado el plan\. Tienes hasta las \d{1,2}:\d{2}\s[ap]\.\sm\. para completar el pago/)).toBeVisible()
  await page.getByRole('button', { name: 'Continuar al pago' }).click()
  await expect(page).toHaveURL(new RegExp(`^https://checkout\\.wompi\\.co/p/\\?.*reference=${referencia}`))

  await sql(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [referencia])
  await page.goto(`/cliente/pagos/${referencia}`)
  await expect(page.getByRole('heading', { level: 1, name: 'El pago venció' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Volver al plan' })).toBeVisible()
  // La hora termina en «a. m.» o «p. m.»: no se le añade otro punto.
  const vencido = page.locator('.pc-comprobante .pc-texto')
  await expect(vencido).toContainText(/El plazo para pagar terminó a las \d{1,2}:\d{2}\s[ap]\.\sm\. No se activó el plan/)
  expect(await vencido.innerText()).not.toContain('..')
})
