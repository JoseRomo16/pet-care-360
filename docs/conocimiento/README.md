# Base de conocimiento — cómo se escribe

Aquí vivirán los artículos que explican PETCARE 360° a quien lo usa (clientes y profesionales), a quien lo administra y a quien da soporte. Se escriben para que los lea una persona **y**, más adelante, un asistente con IA que responda con ellos. Por eso tienen reglas más estrictas que el resto de la documentación del repositorio.

> **Estado:** la estructura la creó la etapa D1 de [`docs/PLAN_DOCUMENTACION.md`](../PLAN_DOCUMENTACION.md). La etapa D2 escribió los **11 artículos para clientes** y las **50 preguntas de evaluación**; la etapa D3 escribió los de profesionales, administración y soporte; la D4 escribió los técnicos, y la D5 agregó un validador que revisa en el CI el encabezado, los enlaces, los códigos de error y los datos internos en artículos públicos (`node .github/scripts/validar-docs.mjs`). Las demás reglas de escritura se revisan a mano.

## Carpetas

| Carpeta | Para quién | Qué tendrá | Etapa |
|---|---|---|---|
| [`cliente/`](./cliente/README.md) | Clientes (dueños de mascotas) | Cómo agendar, pagar, cancelar, ver el historial, pedir ayuda (**11 artículos**) | D2 |
| [`profesional/`](./profesional/README.md) | Profesionales (rol Personal) | Su agenda, «voy en camino», «no puedo atenderla», tratamiento | D3 |
| [`administrador/`](./administrador/README.md) | Administración | Panel, catálogo, personal, devoluciones, Finanzas, bandeja de ayuda | D3 |
| [`soporte/`](./soporte/README.md) | Quien atiende consultas | Catálogo de errores, casos frecuentes, escalamiento | D3 |
| [`tecnico/`](./tecnico/README.md) | Quien opera el sistema | Arquitectura, integraciones y procedimientos ante fallas | D4 |
| [`evaluacion/`](./evaluacion/README.md) | Quien prueba el asistente | 50 preguntas de control, 10 de ellas «no responder» (**`preguntas.yaml`**) | D2 |

Además: [`glosario.md`](./glosario.md) define cada término una sola vez. Los artículos lo enlazan en vez de redefinir.

## El encabezado de cada artículo

Cada artículo empieza con un bloque entre `---`, con **los ocho campos**, en este orden:

```yaml
---
id: cliente-cancelar-cita
titulo: ¿Hasta cuándo puedo cancelar una cita?
audiencia: [cliente]
visibilidad: publica
temas: [cancelar, reprogramar, devolución]
errores: [CANCELACION_TARDIA]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/api/src/modules/citas/citas.service.js
revisado: 2026-12-28
---
```

| Campo | Qué lleva |
|---|---|
| `id` | Identificador único y **estable** (no cambia aunque se renombre el archivo): `carpeta-tema-en-minusculas-con-guiones`. |
| `titulo` | El título como lo preguntaría una persona («¿Cómo…?», «¿Por qué…?», «¿Qué pasa si…?»). |
| `audiencia` | Lista con uno o más de: `cliente`, `profesional`, `administrador`, `soporte`, `tecnico`. |
| `visibilidad` | `publica` o `interna`. **Pública**: puede mostrarse a cualquier persona, también por medio del asistente que atiende a clientes. **Interna**: solo para el equipo (administración, soporte, técnico). No habla de quién puede ver el repositorio —que es público—, sino de a quién se le muestra el contenido. |
| `temas` | Palabras clave con las que alguien buscaría el artículo. |
| `errores` | Códigos de error de la API que el artículo explica (`[]` si ninguno). Cada código debe existir en [`api-contract.md`](../../apps/api/specs/api-contract.md). |
| `fuentes` | Archivos del repositorio de donde sale **cada dato** del artículo (especificación o código). Nunca «lo supe por…». |
| `revisado` | Fecha `AAAA-MM-DD` en que se comprobó el artículo contra las fuentes. Se actualiza cada vez que cambia el comportamiento que describe. |

## Reglas de escritura

1. **Un tema por sección, con el título como lo preguntaría una persona.** Cada sección empieza con un `##` y **se entiende sola**: un asistente lee fragmentos, así que no se escribe «como vimos arriba» ni «ver la sección anterior». Si hace falta un dato de otra parte, se repite el sujeto o se enlaza al artículo.
2. **Cada dato tiene una sola fuente.** Si dos artículos necesitan el mismo dato, uno lo dice y el otro lo enlaza. La fuente del dato es el código o la especificación; el artículo la cita en `fuentes`.
3. **Los precios y los planes no se copian.** Salen de la API (`GET /catalogo/publico`, `GET /planes`) y el artículo dice dónde verlos. Lo mismo vale para los valores configurables: ciudades de cobertura, anticipación mínima y traslado salen de `GET /configuracion`; los plazos de «Necesito ayuda», de [`11-ayuda.md`](../../apps/api/specs/features/11-ayuda.md). Un número copiado se desactualiza.
4. **Solo se documenta lo que ya funciona.** Se comprueba contra el código, no contra la intención. Lo que no existe, no se explica ni se promete.
5. **Lo que falte se marca «POR COMPLETAR»**, en mayúsculas y con lo que falta (`POR COMPLETAR: horario de atención`). **No se inventan** datos legales, precios, horarios ni porcentajes. El asistente debe poder reconocer esa marca y derivar a una persona.
6. **Lo legal lo decide el abogado.** Los artículos no interpretan la ley ni sustituyen los Términos o la Política; los enlazan (`/terminos`, `/privacidad`). Los Términos están en revisión legal.
7. **Nada de datos privados.** El repositorio es público: ningún artículo, ni siquiera uno interno, lleva claves, tokens, correos personales ni datos de clientes. Las cuentas de demostración que ya figuran en el repositorio se pueden citar tal como están; no se agregan otras.
8. **Un artículo `publica` no revela cómo está hecho el sistema por dentro:** ni rutas de administración, ni variables de entorno, ni nombres de tablas, ni cómo se configura un servicio. Eso va en artículos `interna`.
9. **Estilo:** español de Colombia, trato de «tú», frases cortas, pasos numerados cuando hay que hacer algo, el nombre del botón tal como aparece en la app. Sin promesas («siempre», «en minutos») que el sistema no cumpla.
10. **Cuando cambia el comportamiento, cambia el artículo en el mismo PR** (y su campo `revisado`).

## Reglas transversales que los artículos deben respetar

- **Los correos automáticos no se responden.** Para escribir al equipo se usa «Necesito ayuda» dentro de la app. Regla única en [`09-notificaciones.md`](../../apps/api/specs/features/09-notificaciones.md#responder-a-los-correos-regla-%C3%BAnica); los artículos la enlazan, no la reescriben.
- **El asistente no decide dinero ni casos.** Las devoluciones fuera de las reglas automáticas, las excepciones y los reclamos de datos personales los decide una persona de la administración; el artículo explica el proceso y deriva.

## Plantilla de un artículo

```markdown
---
id: …
titulo: …
audiencia: […]
visibilidad: publica | interna
temas: […]
errores: […]
fuentes:
  - …
revisado: AAAA-MM-DD
---

## ¿Pregunta que haría la persona?
Respuesta que se entiende sola, con el sujeto explícito.

1. Paso uno, con el nombre del botón.
2. Paso dos.

Si falta un dato: POR COMPLETAR: qué falta.

## ¿Otra pregunta?
…
```
