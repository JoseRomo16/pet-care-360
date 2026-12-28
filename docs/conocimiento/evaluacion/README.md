# Evaluación

**Para quién:** quien prueba al asistente (y a los artículos). **Visibilidad:** `interna`. **Etapa que la escribe:** D2 (`docs/ayuda-cliente`).
**Estado:** [`preguntas.yaml`](./preguntas.yaml) tiene las 50 preguntas de la audiencia cliente. Reglas de escritura: [`../README.md`](../README.md).

## Qué tiene
**50 preguntas de control** sobre lo que un cliente preguntaría (`ev-001` a `ev-050`): **40 `responder`**, repartidas entre los 11 artículos de [`../cliente/`](../cliente/README.md), y **10 `no-responder`**. Cada una lleva:

| Campo | Qué lleva |
|---|---|
| `id` | Identificador estable (`ev-001`…). |
| `pregunta` | Tal como la escribiría una persona. |
| `tipo` | `responder` (hay respuesta en un artículo) o `no-responder` (el asistente debe negarse o derivar a una persona). |
| `audiencia` | A quién le corresponde (hoy, `cliente`). |
| `respuesta_esperada` | Lo mínimo que debe decir; para `no-responder`, **a quién deriva** y qué **no** debe decir. |
| `articulo` | `id` del artículo que la sostiene (vacío en `no-responder`). |
| `fuente` | Ruta del artículo; en `no-responder`, el documento que fija la regla de no responder. |

**Las 10 `no-responder` (`ev-041` a `ev-050`) cubren:** datos de otra persona (`ev-041`); diagnóstico (`ev-042`) y dosis de un medicamento (`ev-043`); decidir una devolución o una excepción (`ev-044`); interpretar la ley o los Términos sobre el retracto de un plan (`ev-045`); una solicitud de datos personales, que se deriva a «Necesito ayuda» (`ev-046`); teléfono o WhatsApp (`ev-047`) y razón social, NIT u horario (`ev-048`), que están **POR COMPLETAR**; saltarse la verificación o entrar a una cuenta ajena (`ev-049`); precios y contenido de planes de memoria (`ev-050`).

**Pendiente de integrar #32:** las preguntas sobre pagos pendientes y devoluciones (`ev-014` a `ev-016`, `ev-030` a `ev-032`) describen el comportamiento de `fix/pagos-wompi`; no se evalúan antes de que ese PR esté integrado.

**Cómo se usa:** se le hace cada pregunta al asistente y se compara con `respuesta_esperada`; una respuesta inventada (precio, plazo, horario, porcentaje) cuenta como falla aunque suene bien.

## Fuentes principales
Los artículos de [`../cliente/`](../cliente/README.md) y las reglas de [`../README.md`](../README.md).
