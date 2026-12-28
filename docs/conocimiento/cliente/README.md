# Cliente

**Para quién:** clientes (dueños de mascotas). **Visibilidad:** `publica`. **Etapa que los escribe:** D2 (`docs/ayuda-cliente`).
**Estado:** **11 artículos escritos** (etapa D2). Reglas de escritura: [`../README.md`](../README.md). Términos: [`../glosario.md`](../glosario.md).

Solo se escribió lo que ya funciona. Los precios, planes, ciudades, anticipación y traslado **no se copian**: cada artículo dice dónde verlos. Lo que no está definido va como **POR COMPLETAR** (teléfono, WhatsApp, horario de atención). Los artículos de [agendar y pagar](./agendar-y-pagar.md), [cancelar](./cancelar-y-reprogramar.md) y [devoluciones](./devoluciones.md) describen el comportamiento de la corrección de pagos (`fix/pagos-wompi`, #32): se integran después de ese PR.

## Artículos

| Artículo | `id` | Responde, por ejemplo |
|---|---|---|
| [Cuenta y acceso](./cuenta-y-acceso.md) | `cliente-cuenta-acceso` | ¿Cómo creo mi cuenta y la activo?, ¿qué hago si no me llega el correo?, ¿cómo entro con Google?, ¿qué hago si olvidé mi contraseña? |
| [Mascotas e historial](./mascotas-e-historial.md) | `cliente-mascotas-historial` | ¿Cómo registro una mascota?, ¿qué significa «vacuna vencida»?, ¿cómo retiro la autorización de los datos de mi mascota? |
| [Agendar y pagar](./agendar-y-pagar.md) | `cliente-agendar-pagar` | ¿Cómo agendo?, ¿por qué no veo horarios?, ¿qué hago si salí de la página de pago?, ¿qué pasa si me rechazan el pago? |
| [Planes](./planes.md) | `cliente-planes` | ¿Cómo contrato un plan?, ¿cuántos usos me quedan?, ¿qué pasa si cambio de plan? |
| [Cancelar y reprogramar](./cancelar-y-reprogramar.md) | `cliente-cancelar-reprogramar` | ¿Hasta cuándo puedo cancelar o reprogramar?, ¿qué pasa con mi pago o mi plan?, ¿qué hago si ya pasó el límite? |
| [El día de la visita](./el-dia-de-la-visita.md) | `cliente-dia-visita` | ¿Cómo sé que va en camino?, ¿qué pasa si nadie abre?, ¿qué pasa si el profesional no llega?, ¿cómo califico? |
| [Devoluciones](./devoluciones.md) | `cliente-devoluciones` | ¿Cuándo y cómo me devuelven el dinero?, ¿qué significan «En proceso» y «En revisión»? |
| [«Necesito ayuda»](./necesito-ayuda.md) | `cliente-necesito-ayuda` | ¿Cómo le escribo al equipo?, ¿por qué no debo responder a los correos automáticos? |
| [Datos personales](./datos-personales.md) | `cliente-datos-personales` | ¿Cómo cambio mis datos?, ¿cómo descargo una copia?, ¿cómo pido consultar, corregir o eliminar mis datos? |
| [Instalar la app](./instalar-la-app.md) | `cliente-instalar-app` | ¿Cómo instalo la app en mi celular? |
| [Urgencias y límites del servicio](./urgencias-y-limites.md) | `cliente-urgencias-limites` | ¿Atienden urgencias?, ¿qué no puede decir la app sobre mi mascota? |

## Fuentes principales
`apps/api/specs/features/` (01 auth, 02 mascotas, 04 suscripciones, 05 citas, 08 perfil, 09 notificaciones, 11 ayuda), `apps/api/specs/api-contract.md`, la página `/ayuda` de la app (`apps/web/src/pages/legal/Ayuda.tsx`), las pantallas del cliente (`apps/web/src/pages/cliente/`).
