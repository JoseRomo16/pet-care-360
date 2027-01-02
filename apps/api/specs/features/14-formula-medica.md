# Feature 14 — Fórmula médica: documento PDF

**Estado:** en uso desde H2 (turno 5): tablas (migración 023), rutas y pantallas. El generador del documento está en
`apps/api/src/modules/formulas/` y carga pdfkit solo al dibujar, no al arrancar.

## Contrato
| Función | Archivo | Qué hace |
|---|---|---|
| `generarFormulaPdf(contenido, { ejemplo, borrador })` → `Promise<Buffer>` | `formulas.pdf.js` | Valida y genera el PDF. No usa base, red ni reloj |
| `validarContenidoFormula(contenido)` | `formulas.pdf.js` | Devuelve el contenido limpio, que es **lo que se debe guardar**. Error: 400 `VALIDATION_ERROR` con `details [{ campo, mensaje }]` |
| `huellaPdf(buffer)` | `formulas.pdf.js` | SHA-256 en hexadecimal |
| `calcularEtapas(inicio, etapas, fechaControl)` | `formulas.etapas.js` | `[{ tipo, dias, inicio, fin }]`. Calcula **fechas, nunca dosis** |
| `diaEnColombia(instante)` | `formulas.etapas.js` | El día en Colombia, para la fecha de inicio |
| `revisarFirma(bytes)` | `formulas.firma.js` | Comprueba la imagen real y le quita los datos ocultos. Lanza `FirmaInvalida` |

### Contenido (`contenidoFormulaSchema`, `version: 1`)
Es una **copia** en JSON de lo impreso, estricta (un campo desconocido se rechaza). Obligatorio, salvo lo marcado con `?`:
- `consecutivo` `F-AAAA-000000`, `historia_clinica` `HC-000000`, `fecha_atencion` (AAAA-MM-DD) y `emitida_en` (instante con zona).
- `empresa` { nombre, lema?, razon_social?, nit?, telefono? } · `propietario` { nombre, documento, telefono?, direccion? }.
- `mascota` { nombre, especie, raza?, sexo M/H, edad? (texto ya calculado), `peso`: { kg } **o** { motivo_sin_peso } }.
- `alergias` { lista de alergias registradas, `ficha`, `revisadas: true` }. `ficha` es el texto libre `condiciones_medicas` de la mascota, tal cual y sin clasificarlo: se imprime como «Informado en la ficha (alergias o condiciones médicas)», junto a la lista. «Ninguna informada por el propietario» solo sale si no hay ni alergias ni texto. Lo pone la API y queda guardado; un texto de más de 4000 caracteres impide emitir, nunca se recorta.
- `medicamentos` (1 a 20) { nombre genérico, nombre_comercial?, forma, concentracion?, via, `cantidad` { valor, unidad }, inicio,
  `etapas` (1 a 6) { dosis, frecuencia, duracion }, indicaciones?, reemplazo? }.
  `duracion`: { tipo: 'dias', dias 1 a 730 } · { tipo: 'hasta_control' } · { tipo: 'indefinida' }.
- `diagnostico?`, `antecedentes?`, `pronostico?`, `examenes_solicitados` (hasta 15) { nombre, nota? }, `recomendaciones?`, `nota_compra?`, `proximo_control?`.
- `profesional` { nombre, titulo, tarjeta, firma? (PNG o JPEG en base64) } · `anulacion?` { anulada_en, motivo }.

### Fechas de las etapas
- El día de inicio es el día 1 y cada etapa empieza al día siguiente de terminar la anterior: 2 días desde el 30 dic son 30 y 31 dic.
- Se rechaza una etapa después de una **indefinida** o de una **«Hasta el control»**, y «Hasta el control» si no hay fecha de control o si el
  control es el mismo día en que la etapa empezaría, o antes.
- Si las fechas quedan a más de 180 días de la atención, llevan el año.

## Reglas del documento
- Carta, una columna, legible en blanco y negro (ningún dato depende del color). Lo opcional vacío no se imprime.
- Un medicamento pasa entero a la página siguiente si cabe en una; si no, continúa con su nombre y «(continúa)».
- **Firma, nombre y tarjeta son un solo bloque**: nunca se separan. Van con el último dato clínico cuando caben juntos.
- Encabezado mínimo desde la página 2. Pie con consecutivo y «Página X de Y» en todas. El documento no agrega direcciones web.
- Anulada: fecha y motivo en la primera página, aviso en todas y «ANULADA» en gris claro **detrás** del texto.
- `ejemplo: true` agrega la franja «EJEMPLO CON DATOS FICTICIOS. SIN VALIDEZ» en todas.
- Siempre imprime que no reemplaza el recetario oficial de medicamentos de control especial.
- Metadatos: el título lleva solo el consecutivo. Ni autor ni nombres.
- Etiquetado (títulos, listas, tablas, firma con texto alternativo, idioma es-CO). **No se declara conforme con PDF/UA**: no se ha validado.

## Seguridad y límites
- **Firma:** hasta 200 KB, 2.000 px por lado y 2 megapíxeles. PNG de 8 bits sin entrelazar (se revisan sumas de control y que se descomprima
  justo a su tamaño) o JPEG común (se revisa la estructura, no cada píxel). Se quitan ubicación, comentarios y lo que haya tras el final.
- **Texto:** longitud máxima por campo. Se quitan caracteres de control, invisibles y de dirección. Un carácter que la fuente no tiene se
  **rechaza en los medicamentos** (podría cambiar lo que se entiende) y sale como «□» en los demás datos (un emoji en el nombre de la mascota
  no debe impedir la emisión).
- El contenido y el PDF tienen datos personales y de salud: no se escriben en registros ni en mensajes de error.

## Mismo contenido, mismos bytes
La fecha del documento sale de `emitida_en` (o de `anulada_en`) y los textos de fecha no usan `Intl`. La igualdad vale **con la misma versión
de Node, pdfkit y fuentes**. Por eso en H2 el PDF se guarda al emitir y la huella se calcula sobre los bytes guardados: no se debe
regenerar para comprobarla.

## Decisión: pdfkit
Render gratuito tiene poca memoria: se descarta un navegador. Comparación hecha el 31-12-2026 con los datos de npm:

| | pdfkit 0.21.0 (elegida) | pdf-lib 1.17.1 |
|---|---|---|
| Última publicación | noviembre de 2026 | mayo de 2022 (2022 también `@pdf-lib/fontkit`) |
| Licencia | MIT | MIT |
| Tamaño publicado | 4,8 MB, más sus dependencias | 19,5 MB |
| Fuentes TTF incrustadas en subconjunto, texto seleccionable, tildes, ñ y ½ | Sí, comprobado | Necesita el paquete aparte `@pdf-lib/fontkit` |
| Etiquetado de accesibilidad | Incluido | No trae funciones para eso; habría que armarlo a mano |
| `npm audit` | 0 | 0 |

pdf-lib sirve para modificar un PDF existente, que aquí no hace falta. `unpdf` (MIT, solo desarrollo) lee los PDF en las pruebas con pdf.js.

**Medido** (Node 22, equipo de desarrollo, 12 medicamentos, 3 páginas, 58 KB): primera vez unos 0,35 s contando la carga; después, mediana de
unos 40 ms. Proceso completo: 37 MB antes y 96 MB de pico tras la primera; 60 seguidas llegaron a 224 MB porque la memoria se libera con
retraso. No se ha medido en Render.

Fuentes: Inter y Bricolage Grotesque en TTF estáticas, con su licencia OFL. Cómo se generaron: `src/modules/formulas/fuentes/LEEME.md`.

## Emisión, lectura y anulación (H2, migración 023)
- **Tablas** (RLS y permisos de `petcare_app`, sin `DELETE` salvo la firma): `formula` (contenido, firma de ese momento, PDF y huella), `formula_item`, `formula_etapa`, `formula_consecutivo`, `examen_solicitado`, `personal_firma`, `formula_acceso`; `medicamento_mascota` y `tratamiento` suman columnas. Nada se borra ni se transforma.
- **Emite** un médico veterinario con tarjeta y firma, asignado a la cita: **Confirmada** desde su día o **Realizada**, siempre hasta 30 días después de la visita. Una vigente por visita.
- **Número** `F-AAAA-000000` (por año) en la misma transacción: dos a la vez no repiten y una emisión fallida no deja hueco. La `clave` del envío hace que un doble toque no emita dos; si esa fórmula se anuló o el contenido cambió, responde 409 `ENVIO_YA_USADO`. Historia `HC-` + id de la mascota.
- **Quién la lee:** el dueño, quien la emitió y un veterinario con cita vigente de la mascota. La administración ve número, fecha, estado y profesional, y en la atención no recibe motivo, temperatura, hallazgos ni diagnóstico. El estilista, nada. La valoración clínica y los exámenes solo los registra el médico veterinario asignado. Cada consulta y descarga queda en `formula_acceso`.
- **Anula** quien la emitió; la administración solo si esa persona está desactivada. Siempre con motivo (quién y cuándo quedan). El PDF guardado no se reescribe: la copia «ANULADA» se arma al descargar.
- Con una fórmula vigente la visita no pasa a «Cancelada» ni a «No atendida», no se reprograma y no cambia de profesional (409 `FORMULA_VIGENTE`, para todos). Se revisa con la cita bloqueada, así que no se cruza con una emisión. Motivo: quien emitió dejaría de ver la visita y no podría anular. Las cancelaciones automáticas solo tocan reservas «Pendiente de pago», que nunca tienen fórmula. «No puedo atenderla» sí se recibe: la pantalla le dice al veterinario que anule primero.
- **Peso:** la atención trae el registrado en la visita. Si al emitir cambia (o no había), queda en la visita, en la ficha y en el PDF; si no cambia, la ficha se deja como está.
- Al emitir, los medicamentos pasan a «qué toma ahora» y los exámenes quedan pendientes; al anular se retiran sin borrarse. Las alergias que agregue el veterinario quedan en la ficha. Un examen ya pedido al registrar la atención pasa a la fórmula sin duplicarse, y repetir el mismo registro de atención no lo duplica. Los medicamentos de fórmula no gastan el tope de la ficha.
- Se genera de a una (cola en el proceso). El día 1 es el de la emisión; un medicamento puede empezar después, nunca antes.
- Sin razón social o NIT configurados (`EMPRESA_RAZON_SOCIAL`, `EMPRESA_NIT`), esa línea no se imprime. `borrador: true` marca la vista previa.
- La supresión de una cuenta es manual: las fórmulas no se borran en cascada; cuánto conservarlas está por confirmar.

### Debe confirmarlo un abogado
- Validez de la firma en imagen; si hace falta firma manuscrita o electrónica certificada.
- Datos obligatorios de la fórmula, y si la cantidad debe ir también en letras.
- Texto del aviso del recetario oficial, tiempo de conservación y uso del documento del propietario.

### Debe confirmarlo un veterinario
- Que la muestra y los campos basten, y que emitir sin firma (espacio para firmar a mano) tenga sentido.
- Que el día de la atención cuente como día 1, aunque la visita sea en la tarde.
- Que no haya etapas después de «Hasta el control», y los límites de 6 etapas y 730 días.
- Los nombres «Primera, Después, Luego, Etapa 4…» y el texto «Revisado antes de formular».

## Pruebas
`tests/formula_pdf.test.js` y `tests/formulas_api.test.js`. Vista previa con datos ficticios: `npm run formula:preview` (carpeta `.formula-preview/`, no se versiona).
