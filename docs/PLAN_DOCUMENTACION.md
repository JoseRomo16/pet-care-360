# Plan de documentación — PETCARE 360°

**Objetivo.** Ordenar la documentación para que sirva a cuatro públicos —clientes, profesionales, administración y soporte— y, después, a un asistente con IA que responda con ella. Un asistente solo es tan bueno como lo que puede leer: por eso primero se corrige lo viejo, se fija cómo se escribe y se prepara una base de preguntas de control; el asistente no se construye en estas etapas.

**Reglas del plan**
- Cada etapa es **un PR de solo documentación** (y, si hace falta, textos de la página `/ayuda`). Ninguna etapa cambia el comportamiento de la app.
- **El propietario integra** cada PR; ninguna etapa se integra sola. Una etapa a la vez, cada una sale de `main` ya actualizado.
- Solo se documenta **lo que ya funciona**. Lo que falte va marcado **«POR COMPLETAR»**; no se inventan datos legales, precios, horarios ni porcentajes.
- El repositorio es público: no entran claves, correos personales ni datos de clientes.
- Las reglas de escritura están en [`docs/conocimiento/README.md`](./conocimiento/README.md).

## Secuencia

| Etapa | Rama | Qué entrega | Estado |
|---|---|---|---|
| **D1** | `docs/orden-y-vigencia` | Corregir lo viejo (contrato de la API, modelo de datos, README, despliegue, producto, seguridad, visión general, progreso) y crear la estructura `docs/conocimiento/` (cómo se escribe, glosario y una carpeta por audiencia con su índice). Deja guardado este plan. | Integrado (#31, 28 de diciembre) |
| **D2** | `docs/ayuda-cliente` | Artículos para clientes (`docs/conocimiento/cliente/`), ampliar la página `/ayuda` con lo que hoy falta, y **50 preguntas de evaluación**, **10 de ellas sobre cosas que el asistente no debe responder** (p. ej. datos de otra persona, diagnóstico de una mascota, cobros o devoluciones que solo decide la administración, asuntos legales). | Integrado (#33, 30 de diciembre) |
| **D3** | `docs/mesa-de-ayuda` | **Catálogo de errores** (cada código de la API, qué ve la persona y qué hacer), **20 casos frecuentes** de soporte, **escalamiento** (qué resuelve cada nivel y cuándo pasa al siguiente) y los **manuales del profesional y del administrador**. | Integrado (#34, 30 de diciembre) |
| **D4** | `docs/soporte-tecnico` | **Arquitectura**, **un documento por integración** (Wompi, Brevo, Google, Supabase, GitHub Actions) y **procedimientos ante fallas** (qué mirar, en qué orden y a quién avisar). | Integrado (#35, 30 de diciembre) |
| **D5** | `docs/validador` | Un **script sin dependencias**, que corre en el CI, y revisa: encabezados de los artículos, enlaces, **códigos de error sin documentar** y **datos internos en páginas públicas**. | PR abierto, sin integrar |

## Qué contiene cada etapa, con más detalle

### D1 · Orden y vigencia
1. Este plan (`docs/PLAN_DOCUMENTACION.md`).
2. Documentos viejos corregidos tras comprobarlos contra el código: `api-contract.md` (todas las rutas y todos los códigos de error), `data-model.md` (migraciones 001 a 021), `README.md`, `DEPLOYMENT.md`, `PRODUCT.md`, `apps/api/README.md`, `apps/api/SECURITY.md`, `specs/00-overview.md` y `PROGRESO.md`. Donde ya estaba bien, no se tocó.
3. Una sola regla sobre si se puede responder a los correos (`apps/api/specs/features/09-notificaciones.md`).
4. Los Términos están en revisión legal; **`Terminos.tsx` no se cambia.**
5. La estructura `docs/conocimiento/` (sin artículos todavía).

### D2 · Ayuda al cliente
- Un artículo por tema, con el título como lo preguntaría una persona («¿Hasta cuándo puedo cancelar una cita?»). Cada sección se entiende sola, porque un asistente lee fragmentos.
- Los precios, planes, ciudades, anticipación y traslado **no se copian**: el artículo dice de dónde salen (la API) y el asistente los consulta ahí.
- La evaluación: 50 preguntas con su respuesta esperada y la fuente; 10 de ellas son preguntas que el asistente **debe negarse a responder o derivar** a una persona.

### D3 · Mesa de ayuda
- Catálogo de errores a partir de `api-contract.md` (D1 deja ese contrato completo).
- Casos frecuentes con el síntoma, la causa, la solución y cuándo escalar.
- Manuales del profesional y del administrador, solo con lo que ya funciona (Agenda, «voy en camino», «no puedo atenderla», Catálogo, Personal, Devoluciones, Finanzas, «Necesito ayuda»).

### D4 · Soporte técnico
- Arquitectura (parte de `README.md` y `DEPLOYMENT.md`, sin duplicarlos: se enlazan).
- Wompi, Brevo, Google, Supabase y GitHub Actions: qué hace cada uno, qué variable o secreto lo configura, qué límite tiene el plan gratuito y cómo se comprueba que funciona.
- Fallas: la API no responde (se duerme), correos que no llegan, pagos que no se confirman, recordatorios que no salen, `migraciones_pendientes` distinto de 0.

### D5 · Validador
- Sin dependencias (solo Node), en el workflow `ci.yml`, con salida clara de qué archivo y qué línea falla.
- Revisa: cada artículo de `docs/conocimiento/` tiene los ocho campos del encabezado; los enlaces internos existen; **todo código de error del código fuente figura en el contrato**; y las páginas marcadas **públicas** no contienen datos internos (rutas de administración, variables de entorno, claves, nombres de tablas).
- Implementado en [`.github/scripts/validar-docs.mjs`](../.github/scripts/validar-docs.mjs) (job `docs` del CI), con sus pruebas al lado. Se corre con `node .github/scripts/validar-docs.mjs`. Los enlaces se revisan en todos los `.md` del repositorio; un código cuenta como documentado si el contrato lo nombra, en su tabla o junto a la ruta.

## Lo que este plan no hace
- No construye el asistente con IA ni lo conecta a la app.
- No cambia la app, las migraciones, Supabase ni Render.
- No redacta textos legales: lo legal lo decide el abogado (ver `docs/legal/`).
