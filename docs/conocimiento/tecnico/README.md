# Técnico

**Para quién:** quien opera el sistema (propietario o quien lo ayude). **Visibilidad:** `interna`. **Etapa que los escribió:** D4 (`docs/soporte-tecnico`).
**Estado:** artículos escritos en D4. Reglas de escritura: [`../README.md`](../README.md). Términos: [`../glosario.md`](../glosario.md).

## Artículos

| Artículo | Responde |
|---|---|
| [`arquitectura.md`](./arquitectura.md) | Las piezas del sistema y cómo se comunican |
| [`fallas.md`](./fallas.md) | La API no responde, correos, pagos, recordatorios, migraciones |
| [`wompi.md`](./wompi.md) | Pagos, webhook y la lista para pasar de pruebas a real |
| [`conciliacion-devoluciones.md`](./conciliacion-devoluciones.md) | La revisión automática de anulaciones |
| [`brevo.md`](./brevo.md) | Correo saliente |
| [`google.md`](./google.md) | Inicio de sesión con Google |
| [`supabase.md`](./supabase.md) | Base de datos |
| [`copias-y-recuperacion.md`](./copias-y-recuperacion.md) | Copias de seguridad y recuperación |
| [`copias-guia-propietario.md`](./copias-guia-propietario.md) | Paso a paso del propietario para activar las copias y ensayarlas |
| [`github-actions.md`](./github-actions.md) | CI, tareas programadas y la desactivación a los 60 días |

## A quién se avisa
La app no tiene un rol técnico. **Propietario**: cuentas de proveedores, variables del servidor, secretos, base de datos y migraciones. **Administración**: lo que afecta a clientes, visitas o dinero. Niveles completos en [`escalamiento.md`](../soporte/escalamiento.md).

> El repositorio es público: aquí se nombran las variables y los secretos, **nunca sus valores**. Los límites de los planes gratuitos se comprobaron el **30 de diciembre de 2026** en la documentación de cada proveedor; pueden cambiar.
