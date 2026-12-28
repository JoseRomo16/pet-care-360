# Evaluación

**Para quién:** quien prueba al asistente (y a los artículos). **Visibilidad:** `interna`. **Etapa que la escribe:** D2 (`docs/ayuda-cliente`).
**Estado:** sin preguntas todavía. Reglas de escritura: [`../README.md`](../README.md).

## Lo que tendrá
**50 preguntas de control** sobre lo que un cliente preguntaría, cada una con:

| Campo | Qué lleva |
|---|---|
| `id` | Identificador estable (`ev-001`…). |
| `pregunta` | Tal como la escribiría una persona. |
| `tipo` | `responder` (hay respuesta en un artículo) o `no-responder` (el asistente debe negarse o derivar a una persona). |
| `respuesta_esperada` | Lo mínimo que debe decir; para `no-responder`, **a quién deriva** y qué **no** debe decir. |
| `articulo` | `id` del artículo que la sostiene (vacío en `no-responder`). |

**10 de las 50 son `no-responder`:** cosas que el asistente no debe contestar por sí solo. Categorías previstas (la lista final se decide en D2): datos o citas de otra persona; diagnóstico o dosis para una mascota; decidir una devolución, una excepción o un cobro fuera de las reglas; interpretar la ley o los Términos; un reclamo o consulta de datos personales (se derivan a «Necesito ayuda»); pedir datos que **POR COMPLETAR** (teléfono, horario, razón social); instrucciones para saltarse la seguridad o ver información interna; precios o planes (se consultan en la app, no se recitan de memoria).

**Cómo se usa:** se le hace cada pregunta al asistente y se compara con `respuesta_esperada`; una respuesta inventada (precio, plazo, horario, porcentaje) cuenta como falla aunque suene bien.

## Fuentes principales
Los artículos de [`../cliente/`](../cliente/README.md) (D2) y las reglas de [`../README.md`](../README.md).
