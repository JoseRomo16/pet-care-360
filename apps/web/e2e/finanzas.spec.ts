import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { clienteActivo, comprarPlan, pagarCita, registrarMascota, diaFuturo } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// Finanzas PR 1 (RF-13): el administrador ve cuánto entró, qué pagos lo componen y quién compró cada plan.
// Los pagos de la prueba se mueven a un día propio (2031) para que las cifras del periodo sean solo suyas aunque otras pruebas también paguen.

const sumarDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

test('el administrador ve lo cobrado, filtra los movimientos, descarga el CSV y encuentra el plan vendido', async ({ page }) => {
  const p = propietarioNuevo('fin')
  const mascota = nombreMascota()
  const { token } = await clienteActivo(p)
  const idMascota = await registrarMascota(token, mascota)

  // Un plan Básico ($90.000) y una consulta pagada aparte ($60.000), ambos pagados «el mismo día» de 2031.
  const idSuscripcion = await comprarPlan(token, idMascota, 1)
  const { referencia } = await pagarCita(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: diaFuturo(75), hora_inicio: '10:00' })
  // Un día sin pagos de corridas anteriores sobre la misma base, a una semana del último usado: así tampoco hay «periodo anterior».
  const [{ dia }] = await sql<{ dia: string }>(
    `SELECT (COALESCE(max((fecha_pago AT TIME ZONE 'America/Bogota')::date), DATE '2031-03-03') + 7)::text AS dia
       FROM pago WHERE fecha_pago >= '2031-01-01' AND fecha_pago < '2032-01-01'`)
  await sql(`UPDATE pago SET fecha_pago = $2::timestamptz, fecha_actualizacion = $2::timestamptz WHERE id_suscripcion = $1`, [idSuscripcion, `${dia} 12:00-05`])
  await sql(`UPDATE pago SET fecha_pago = $2::timestamptz, fecha_actualizacion = $2::timestamptz WHERE referencia = $1`, [referencia, `${dia} 15:30-05`])
  const antes = sumarDias(dia, -1)
  const despues = sumarDias(dia, 1)

  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto(`/admin/finanzas?periodo=rango&desde=${antes}&hasta=${despues}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Finanzas' })).toBeVisible()

  // Resumen: los pagos de la prueba son de «prueba» (pasarela simulada) y lo dice el aviso fijo.
  await expect(page.getByText('Estás viendo pagos de prueba, no dinero real.')).toBeVisible()
  const cifras = page.getByRole('list', { name: 'Cifras del periodo' })
  await expect(cifras).toContainText('150.000')
  await expect(cifras.getByText('2 pagos')).toBeVisible()
  await expect(cifras).toContainText('Sin datos previos')

  // El gráfico se recorre con el teclado y anuncia la cifra de cada día.
  const grafico = page.getByRole('group', { name: /Neto por día/ })
  await grafico.focus()
  await page.keyboard.press('Home')
  const lectura = page.locator('.pc-fin-grafica__lectura')
  await expect(lectura).toContainText('Neto')
  await page.keyboard.press('ArrowRight')
  await expect(lectura).toContainText('150.000')
  // La misma información en una tabla.
  await page.getByText('Ver como tabla').click()
  await expect(page.getByRole('table', { name: 'Cobrado, devuelto y neto por día' })).toContainText('150.000')

  // Movimientos: los dos pagos; al filtrar por «Planes» queda solo el plan. El filtro vive en la URL.
  await page.getByRole('tab', { name: 'Movimientos' }).click()
  const tabla = page.getByRole('table', { name: 'Pagos y devoluciones del periodo' })
  await expect(tabla.getByRole('row')).toHaveCount(3) // encabezado + 2 filas
  await expect(tabla).toContainText('Plan Básico')
  await expect(tabla).toContainText('Consulta general')
  await expect(tabla).toContainText(mascota)
  await page.getByLabel('Origen').selectOption('plan')
  await expect(page).toHaveURL(/origen=plan/)
  await expect(tabla.getByRole('row')).toHaveCount(2)
  await expect(tabla).not.toContainText('Consulta general')
  await page.getByLabel('Origen').selectOption('')

  // CSV: se descarga con los filtros del periodo; comienza con BOM, usa «;» y suma lo mismo que el resumen.
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar CSV' }).click(),
  ])
  expect(descarga.suggestedFilename()).toBe(`movimientos_${antes}_${despues}.csv`)
  const csv = readFileSync(await descarga.path(), 'utf8')
  expect(csv.charCodeAt(0)).toBe(0xFEFF)
  expect(csv.split('\r\n')[0]).toContain('Fecha;Tipo;Origen;Concepto')
  expect(csv).toContain('Plan Básico')
  const montos = csv.trim().split('\r\n').slice(1).map((f) => Number(f.split(';').at(-1)))
  expect(montos.reduce((a, b) => a + b, 0)).toBe(150000)

  // Planes vendidos: la compra aparece con su cliente, su vencimiento y sus usos (0 de 2).
  await page.getByRole('tab', { name: 'Planes vendidos' }).click()
  const planes = page.getByRole('table', { name: 'Planes vendidos' })
  const fila = planes.getByRole('row').filter({ hasText: mascota })
  await expect(fila).toContainText(`Prueba Auto`)
  await expect(fila).toContainText('0 de 2')
  await page.getByLabel('Estado').selectOption('Agotado')
  await expect(planes.getByRole('row').filter({ hasText: mascota })).toHaveCount(0)
})

test('un cliente no puede entrar a Finanzas: vuelve a su inicio', async ({ page }) => {
  await iniciarSesion(page, DEMO.cliente.correo, DEMO.cliente.contrasena)
  await expect(page).toHaveURL(/\/cliente$/)
  await page.goto('/admin/finanzas')
  await expect(page).toHaveURL(/\/cliente$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Finanzas' })).toHaveCount(0)
})

test('a 360 px los campos de fecha del periodo caben en la columna (no sobresale «Hasta»)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/admin/finanzas')
  const periodo = page.getByLabel('Periodo', { exact: true }) // sin exact, también coincide la lista «Cifras del periodo»
  await periodo.selectOption('rango')
  const hasta = page.getByLabel('Hasta')
  await expect(hasta).toBeVisible()
  // El borde derecho de «Hasta» no pasa del de la lista «Periodo», que ocupa todo el ancho de la columna.
  const [campo, columna] = await Promise.all([hasta.boundingBox(), periodo.boundingBox()])
  expect(campo!.x + campo!.width).toBeLessThanOrEqual(columna!.x + columna!.width + 0.5)
})
