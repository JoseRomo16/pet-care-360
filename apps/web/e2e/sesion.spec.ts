import { expect, test } from '@playwright/test'
import { clienteActivo } from './support/api'
import { quitarConsentimientos } from './support/bd'
import { propietarioNuevo } from './support/datos'
import { DEMO } from './support/entorno'
import { cerrarSesion, iniciarSesion } from './support/sesion'

const ROLES = [
  { rol: 'Administrador', cuenta: DEMO.admin, titulo: 'Panel' },
  { rol: 'Cliente', cuenta: DEMO.cliente, titulo: /^Hola, / },
  { rol: 'Personal (veterinario)', cuenta: DEMO.veterinario, titulo: 'Agenda' },
  { rol: 'Personal (estilista)', cuenta: DEMO.estilista, titulo: 'Agenda' },
]

for (const { rol, cuenta, titulo } of ROLES) {
  test(`${rol}: inicia y cierra sesión, y no puede abrir otro rol`, async ({ page }) => {
    await iniciarSesion(page, cuenta.correo, cuenta.contrasena)
    await expect(page).toHaveURL(new RegExp(`${cuenta.inicio}$`))
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()

    // Una ruta de otro rol devuelve al inicio propio.
    const ajena = cuenta.inicio === '/admin' ? '/cliente' : '/admin'
    await page.goto(ajena)
    await expect(page).toHaveURL(new RegExp(`${cuenta.inicio}$`))

    await cerrarSesion(page)
    // Sin sesión, la zona privada vuelve a pedir acceso.
    await page.goto(cuenta.inicio)
    await expect(page).toHaveURL(/\/acceso$/)
  })
}

test('contraseña incorrecta: mensaje claro y sin sesión', async ({ page }) => {
  await iniciarSesion(page, DEMO.cliente.correo, 'ClaveEquivocada9')
  await expect(page.getByRole('alert')).toContainText('Credenciales inválidas')
  await expect(page).toHaveURL(/\/acceso$/)
  await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible()
})

test('campos vacíos: valida en el cliente sin llamar a la API', async ({ page }) => {
  await page.goto('/acceso')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAccessibleDescription(/Escribe tu contraseña/)
  await expect(page).toHaveURL(/\/acceso$/)
})

test('si cambian los documentos legales, el acceso exige aceptar la versión vigente', async ({ page }) => {
  const p = propietarioNuevo('reacepta')
  const { id_usuario } = await clienteActivo(p)
  await quitarConsentimientos(id_usuario)

  await iniciarSesion(page, p.correo, p.contrasena)
  await expect(page.getByRole('heading', { level: 1, name: 'Actualizamos nuestras condiciones' })).toBeVisible()
  const aceptar = page.getByRole('button', { name: 'Aceptar y continuar' })
  await aceptar.click()
  await expect(page.getByRole('checkbox', { name: /Acepto los Términos y Condiciones/ })).toHaveAccessibleDescription(/Acepta los Términos/)
  await page.getByRole('checkbox', { name: /Acepto los Términos y Condiciones/ }).check()
  await page.getByRole('checkbox', { name: /Autorizo el tratamiento de mis datos personales/ }).check()
  await aceptar.click()
  await expect(page.getByRole('heading', { level: 1, name: /^Hola, / })).toBeVisible()
})
