import { expect, test, type Page } from '@playwright/test'
import { clienteActivo, comprarPlan, registrarMascota } from './support/api'
import { sql } from './support/bd'
import { nombreMascota, propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { iniciarSesion } from './support/sesion'

// Catálogo del administrador: planes anuales hechos desde el panel y plan con compras (su contenido queda congelado).
// Cada prueba crea sus propios planes con un nombre único; no toca los planes de demostración.

// En serie (un solo proceso): el borrado final recoge los planes de AMBAS pruebas y, en paralelo, borraría los de la otra a mitad de camino.
test.describe.configure({ mode: 'serial' })

// Los planes de estas pruebas se borran al terminar: otras pruebas (y la portada) cuentan los planes del catálogo.
test.afterAll(async () => {
  const propios = "(SELECT id_plan FROM plan WHERE nombre ~ '^(Base|Anual|Vendido) E2E ')"
  await sql(`DELETE FROM pago WHERE id_suscripcion IN (SELECT id_suscripcion FROM suscripcion WHERE id_plan IN ${propios})`)
  await sql(`DELETE FROM suscripcion WHERE id_plan IN ${propios}`)
  await sql(`DELETE FROM plan_servicio WHERE id_plan IN ${propios}`)
  await sql("DELETE FROM plan WHERE nombre ~ '^(Base|Anual|Vendido) E2E '")
})

const unico = (p: string) => `${p} ${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 90 + 10)}`

async function abrirCatalogo(page: Page) {
  await iniciarSesion(page, DEMO.admin.correo, DEMO.admin.contrasena)
  await expect(page).toHaveURL(/\/admin$/)
  await page.getByRole('link', { name: 'Catálogo' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Catálogo' })).toBeVisible()
}

/** Crea un plan por periodo por la interfaz: 30 días, con 2 consultas generales incluidas. */
async function crearPlanBase(page: Page, nombre: string, vigencia = '30') {
  await page.getByRole('button', { name: 'Nuevo plan' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill(nombre)
  await page.getByLabel('Descripción').fill('Plan creado por la prueba E2E')
  await page.getByLabel('Precio (COP)').fill('90000')
  await page.getByLabel('Vigencia (días)').fill(vigencia)
  await page.getByLabel('Consulta general').fill('2')
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Plan creado' })).toBeVisible()
  await expect(page.getByRole('row', { name: new RegExp('^' + nombre) })).toBeVisible()
}

test('plan anual desde el panel: las cantidades se ven antes de guardar, la API las calcula y el aviso de portada no desactiva nada', async ({ page }) => {
  const base = unico('Base E2E')
  const anual = unico('Anual E2E')
  await abrirCatalogo(page)
  await crearPlanBase(page, base)

  await test.step('al elegir «Anual» y el plan base se ve lo que incluirá (base × periodos) antes de guardar', async () => {
    await page.getByRole('button', { name: 'Nuevo plan' }).click()
    await page.getByLabel('Tipo de plan').selectOption('Anual')
    await page.getByLabel('Versión anual de').selectOption({ label: `${base} (30 días)` })
    await expect(page.getByText(`Incluirá 12 veces «${base}»`)).toBeVisible()
    await expect(page.getByText('24 × Consulta general')).toBeVisible() // 2 × 12
    await expect(page.getByLabel('Vigencia (días)')).toHaveValue('365')
    await expect(page.getByLabel('Vigencia (días)')).toHaveJSProperty('readOnly', true)
    await page.getByLabel('Nombre', { exact: true }).fill(anual)
    await page.getByLabel('Descripción').fill('Versión anual creada por la prueba E2E')
    await page.getByLabel('Precio (COP)').fill('918000')
    await page.getByRole('button', { name: 'Crear plan' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plan creado' })).toBeVisible()
  })

  await test.step('la tabla lo muestra como anual de ese plan, 365 días y con el contenido que calculó la API', async () => {
    const fila = page.getByRole('row', { name: new RegExp(anual) })
    await expect(fila).toContainText(`Anual · versión de «${base}»`)
    await expect(fila).toContainText('365 días')
    await expect(fila).toContainText('24 × Consulta general')
    const [guardado] = await sql<{ cantidad_incluida: number; vigencia_dias: number }>(
      `SELECT ps.cantidad_incluida, p.vigencia_dias FROM plan p JOIN plan_servicio ps ON ps.id_plan = p.id_plan WHERE p.nombre = $1`, [anual])
    expect(guardado).toEqual({ cantidad_incluida: 24, vigencia_dias: 365 })
  })

  await test.step('desactivar el base avisa que la portada deja de mostrar el anual, pero no lo desactiva', async () => {
    await page.getByRole('row', { name: new RegExp('^' + base) }).getByRole('button', { name: /Editar/ }).click()
    await expect(page.getByText('Sus planes anuales ya creados no cambian al editar este plan.')).toBeVisible()
    await page.getByLabel('Estado').selectOption('Inactivo')
    const aviso = page.getByRole('status').filter({ hasText: 'la portada dejará de mostrar su plan anual' })
    await expect(aviso).toBeVisible()
    await expect(aviso).toContainText(`«${anual}»`)
    await expect(aviso).toContainText('No se desactiva solo')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plan actualizado' })).toBeVisible()

    const filaAnual = page.getByRole('row', { name: new RegExp(anual) })
    await expect(filaAnual).toContainText('No se ve en la portada: su plan base está inactivo')
    await expect(filaAnual).toContainText('Activo') // sigue activo
  })

  await test.step('al editar el anual, el aviso se repite y la vigencia no se puede cambiar', async () => {
    await page.getByRole('row', { name: new RegExp(anual) }).getByRole('button', { name: /Editar/ }).click()
    await expect(page.getByText(`Versión anual de «${base}». Dura siempre 365 días.`)).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'la portada no muestra este anual aunque esté activo' })).toBeVisible()
    await expect(page.getByLabel('Vigencia (días)')).toHaveJSProperty('readOnly', true)
  })
})

test('un plan con compras no deja cambiar sus servicios (409 que dice qué hacer), pero sí su precio aunque el panel reenvíe los mismos servicios', async ({ page }) => {
  const nombre = unico('Vendido E2E')
  const p = propietarioNuevo('vendido')
  await abrirCatalogo(page)
  await crearPlanBase(page, nombre)
  const [{ id_plan }] = await sql<{ id_plan: number }>('SELECT id_plan FROM plan WHERE nombre = $1', [nombre])
  const { token } = await clienteActivo(p)
  await comprarPlan(token, await registrarMascota(token, nombreMascota()), id_plan)

  const editar = () => page.getByRole('row', { name: new RegExp('^' + nombre) }).getByRole('button', { name: /Editar/ }).click()

  await test.step('cambiar una cantidad: el panel muestra el motivo y cómo seguir', async () => {
    await editar()
    await page.getByLabel('Consulta general').fill('5')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    const alerta = page.getByRole('alert').filter({ hasText: 'No se pudo guardar' })
    await expect(alerta).toContainText('ya tiene compras')
    await expect(alerta).toContainText('desactívalo')
    await expect(alerta).toContainText('nombre distinto')
    const [guardado] = await sql<{ cantidad_incluida: number }>('SELECT cantidad_incluida FROM plan_servicio WHERE id_plan = $1 AND id_servicio = 1', [id_plan])
    expect(guardado.cantidad_incluida).toBe(2)
  })

  await test.step('cambiar solo el precio funciona: el panel reenvía los mismos servicios y la API los reconoce iguales', async () => {
    await page.getByLabel('Consulta general').fill('2')
    await page.getByLabel('Precio (COP)').fill('95000')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Plan actualizado' })).toBeVisible()
    const [fila] = await sql<{ precio: number }>('SELECT precio::int AS precio FROM plan WHERE id_plan = $1', [id_plan])
    expect(fila.precio).toBe(95000)
  })
})
