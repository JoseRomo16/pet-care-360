# Plan de implementación: sección «Finanzas» del administrador

**Repo:** `JoseRomo16/pet-care-360` · **Base revisada:** `main` en `e5c6675` (27 dic 2026)
**Para:** Claude Code
**Depende de:** `INFORME_QA_PETCARE.md`

| Orden | Trabajo |
|---|---|
| 1 | QA PR A: visita segura, inasistencias y cancelaciones |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado |
| 3 | **Finanzas PR 1** |
| 4 | QA PR C: roles conectados |
| 5 | **Finanzas PR 2** |
| 6 | QA PR D: salud y pulido |

Las migraciones usan el **siguiente número libre** al momento de crearlas: los PR de QA también añaden.

## 0. Instrucciones para el agente

1. Lee primero `apps/api/specs/constitution.md`, `DESIGN.md`, `PRODUCT.md` y este plan. Si algo contradice la constitución, gana la constitución.
2. Verifica cada referencia de este plan contra el código actual antes de editar. Si algo cambió, adáptalo y dilo en el PR.
3. Trabaja en **dos ramas y dos PR**, en este orden:
   - **PR 1**, `feat/finanzas-ingresos`: Resumen, Movimientos y Planes vendidos.
   - **PR 2**, `feat/finanzas-profesionales`: producción, porcentaje y liquidaciones. Sale de `main` cuando estén integrados el PR 1 y el PR A de QA, que crea `cita.motivo_no_atendida`.
4. Flujo del proyecto: spec → migración → API con pruebas → web → E2E → documentación.
5. **No hagas:** merge a `main`, migraciones contra Supabase, ediciones de migraciones existentes, dependencias nuevas, ni cambios en cómo se aprueba un pago o se consume un plan.
6. Gastos y ganancia (sección 9) queda **fuera** de estos dos PR.

## 1. Objetivo

Que el administrador responda, sin salir de la app:

- ¿Cuánto entró hoy, esta semana, este mes o entre dos fechas? ¿Cuánto se devolvió?
- ¿Qué pagos y devoluciones componen esa cifra?
- ¿Quién compró cada plan, cuándo vence y cuántos usos le quedan?
- ¿Cuánto produce cada profesional y cuánto se le debe?

Es control interno. No reemplaza contabilidad formal ni facturación electrónica.

## 2. Estado actual

| Tema | Hoy | Falta |
|---|---|---|
| Pagos | Tabla `pago`, con plan **o** cita | `/pagos` solo admite rol Cliente |
| Devoluciones | Tabla `devolucion` y pantalla admin | Restarlas de los ingresos |
| Planes | CRUD en Catálogo | Ver compradores, vencimientos y usos |
| Profesionales | Ficha y calificaciones | Producción y pago |
| Visita realizada | `cita.estado = 'Realizada'` | Guardar su valor en ese momento |
| Cliente ausente | Lo crea el PR A de QA | Contarlo como ingreso conservado |

## 3. Reglas de negocio

### 3.1 Dos medidas que nunca se mezclan

- **Cobrado:** dinero que entró, por fecha de pago.
- **Producido:** valor de las visitas realizadas y de aquellas en que nadie abrió la puerta, por fecha de la cita.

Un plan anual se cobra un día y se produce durante un año. La interfaz debe rotular siempre cuál de las dos muestra.

### 3.2 Ingresos

- **Bruto** = suma de `pago.valor` con estado `Aprobado` **o** `Reembolsado`, por `fecha_pago`. Hay que incluir `Reembolsado`: al devolver, el pago cambia de estado, y si se omite se restaría dos veces.
- **Devoluciones** = suma de `devolucion.monto` con estado `Procesada`, por `fecha_proceso`.
- **Neto** = bruto − devoluciones. Puede ser negativo en un día.
- Las devoluciones `Solicitada`, `Fallida` y `Pendiente manual` se muestran como «por devolver» y no restan todavía.
- `Pendiente` y `Rechazado` nunca suman.
- Si nadie abre la puerta no hay devolución, así que ese dinero **permanece en el neto**. Si el administrador hace una excepción o el profesional no asistió, la devolución resta como cualquier otra.
- El neto **no descuenta la comisión de Wompi**, que hoy no se guarda. Dilo en la interfaz.

### 3.3 Fechas

- Todo día se calcula en `America/Bogota`: `(fecha_pago AT TIME ZONE 'America/Bogota')::date`. Usa `ahoraNegocio()` para «hoy».
- `desde` y `hasta` son inclusivos. Por defecto, el mes en curso. Máximo 366 días.
- La semana empieza el lunes.

### 3.4 Pagos de prueba

Wompi sandbox genera pagos `Aprobado` iguales a los reales. Sin una marca, al pasar a producción se sumarían ventas ficticias.

- Nueva columna `pago.es_prueba`.
- `env.pagos.modoPrueba` es `true` si el proveedor es `simulada` o si `WOMPI_PUBLIC_KEY` empieza por `pub_test_`.
- Los dos `INSERT INTO pago` de `pagos.service.js` (`crearCheckout` y `crearCheckoutCita`) escriben ese valor.
- Los reportes muestran solo los pagos del modo activo. En modo prueba, un aviso fijo dice: «Estás viendo pagos de prueba, no dinero real».

### 3.5 Valor producido por visita (PR 2)

| Origen | Cuándo | Valor producido |
|---|---|---|
| `individual` | La cita tiene pago `Aprobado` | `pago.valor` |
| `plan` | La cita tiene `id_suscripcion` con pago aprobado | Prorrateo del precio pagado |
| `sin_cobro` | No hay pago asociado | $0, visible como alerta |

Cada fila guarda además su `tipo`:

| Tipo | Cuándo | Producido |
|---|---|---|
| `realizada` | La visita se hizo | Según la tabla anterior |
| `ausencia` | `No atendida` con motivo `Cliente ausente` y sin excepción | Igual: el cliente no recupera el dinero ni el uso |

`Cancelada`, `Profesional no asistió` y las excepciones no producen valor.

Prorrateo de una unidad del servicio *i*:

```
valor_unitario_i = valor_pagado × precio_base_i / Σ(precio_base_j × cantidad_j)
```

Valores esperados con el catálogo del seed, útiles como casos de prueba:

| Plan | Suma de lista | Consulta | Baño | Vacunación | Desparasitación |
|---|---:|---:|---:|---:|---:|
| Básico, $90.000 | $110.000 | 49.090,91 | 40.909,09 | – | – |
| Integral, $330.000 | $455.000 | 43.516,48 | 36.263,74 | 32.637,36 | 25.384,62 |

Guarda dos decimales y redondea solo al mostrar.

### 3.6 Pago al profesional (PR 2)

- **Porcentaje configurable por profesional**, aplicado al valor producido, que ya incluye el descuento del plan.
- `monto_profesional = round(valor_producido × porcentaje / 100)`, en pesos enteros.
- El porcentaje y el valor se **congelan** al marcar la visita `Realizada` o `Cliente ausente`. Cambiar luego un precio, plan o porcentaje no altera lo ya producido.
- Sin porcentaje definido, el monto queda `NULL` y se muestra «Sin definir», nunca $0. Al definirlo, se completan solo las visitas de ese profesional que lo tienen en `NULL`.
- `Realizada` genera pago. `Cancelada` y `Profesional no asistió` no.
- **Cliente ausente también genera pago**, con el porcentaje normal: el profesional hizo el viaje y el negocio conserva el dinero o el uso.
- Una excepción autorizada antes de liquidar deja el valor y el pago en $0. Si el administrador quiere reconocerle el viaje al profesional, lo paga por fuera.
- La app **registra** que se le pagó. No mueve dinero.

## 4. PR 1: Ingresos

### 4.1 Spec

Crea `apps/api/specs/features/10-finanzas.md` con las reglas de la sección 3 y añade **RF-13, «Consultar finanzas (Administrador)»** a `00-overview.md`, que hoy deja los reportes fuera de alcance.

### 4.2 Migración `NNN_pagos_prueba.sql`

Aditiva e idempotente, dentro de una transacción:

- Añade `es_prueba BOOLEAN NOT NULL DEFAULT TRUE` a `pago`, para que los pagos existentes queden como prueba (el propietario solo ha usado sandbox).
- Después cambia el valor por defecto a `FALSE`.
- Si se vuelve a ejecutar, no debe reclasificar filas.
- Índices en `pago(fecha_pago)` y `devolucion(fecha_proceso)`.

### 4.3 API

Módulo nuevo `src/modules/finanzas/` con `routes`, `controller`, `service` y `schema`. Todo con `requireAuth, requireRole('Administrador')`, montado en `/api/v1/finanzas`.

| Método y ruta | Filtros | Devuelve |
|---|---|---|
| `GET /resumen` | `desde`, `hasta` | Totales, periodo anterior, serie y desgloses |
| `GET /movimientos` | `desde`, `hasta`, `tipo`, `origen`, `medio_pago`, `estado`, `page`, `limit` | `{ data, meta }` |
| `GET /movimientos.csv` | Los mismos, sin paginación | CSV |
| `GET /planes` | `estado`, `id_plan`, `vence_en_dias`, `page`, `limit` | `{ data, meta, por_plan }` |

**Resumen**
- Totales: `bruto`, `devoluciones`, `neto`, `cantidad_pagos`, `por_devolver`.
- Desglose del bruto: planes y citas sueltas, y por medio de pago.
- `anterior`: los mismos totales del periodo previo de igual duración.
- `serie`: un punto por día, con ceros mediante `generate_series`. Si el rango supera 92 días, agrupa por mes e indica `granularidad`.
- `modo_prueba`.

**Movimientos**
- Une pagos y devoluciones procesadas, ambos con fecha, tipo (`pago` o `devolucion`), origen (`plan` o `cita`), concepto, cliente, mascota, medio, estado, referencia y monto con signo.
- Orden por fecha descendente, con desempate estable por tipo e id. `limit` por defecto 50 y máximo 100.
- Sin filtro de estado, muestra solo lo que compone el neto. Los `Pendiente` y `Rechazado` aparecen únicamente al filtrarlos, usan `fecha_actualizacion` y no suman.

**CSV**
- UTF-8 con BOM, separador `;`, montos como números sin formato. Máximo 10.000 filas: si se supera, responde 422 y pide acotar el rango.
- Neutraliza fórmulas: a todo texto que empiece por `=`, `+`, `-`, `@`, tabulación o retorno se le antepone `'`.
- No incluyas documento, teléfono, dirección ni correo.

**Planes vendidos**
- Una fila por compra con pago `Aprobado`: cliente, mascota, plan, valor pagado, fecha, vencimiento, estado efectivo y usos.
- Reutiliza `estadoEfectivo`, `vigenciaRestanteDias` y la regla de consumo de `suscripciones/uso.js`, ya actualizada por el PR A de QA. No dupliques esa lógica y evita una consulta por fila.
- Filtra por estado efectivo **antes** de paginar, para que `meta.total` sea correcto.
- `por_plan`: cantidad vendida e ingresos de cada plan.

### 4.4 Web

- Ruta `/admin/finanzas` en `AreaAdmin.tsx` y entrada «Finanzas» (icono `Wallet`) en `Layout.tsx`, después de Citas.
- **Navegación móvil:** el administrador ya tiene 6 pestañas inferiores. Comprueba la séptima a 360 px. Si no cabe, mueve Perfil al menú de cuenta en móvil.
- Archivos: `pages/admin/finanzas/` (una página por pestaña), `lib/finanzas.ts` (tipos y hooks, como `lib/devoluciones.ts`) y `styles/finanzas.css`.
- Pestañas: **Resumen · Movimientos · Planes vendidos**. Pestaña y filtros viven en la URL, para poder recargar y compartir.
- Selector de periodo común: Hoy, Semana, Mes y Rango. No se aplica a Planes vendidos, que tiene sus propios filtros.
- Reutiliza `Encabezado`, `Seccion`, `Consulta`, `Selector`, `Campo`, `Chip`, `Vacio`, `Pestanas` y la tabla densa de citas.
- Gráfica en SVG propio, sin librerías ni estilos en línea, porque la CSP los restringe. Debe tener tabla equivalente para lector de pantalla, cifra por punto con teclado y táctil, y soportar neto negativo.
- La descarga del CSV necesita el token: añade a `lib/api.ts` una variante que devuelva `Blob` y comparta el manejo de errores de `apiFetch`.
- Comparación con periodo anterior: si el anterior es $0, muestra «Sin datos previos», no un porcentaje.
- En el Panel, añade una cifra «Ingresos de hoy» que lleve a Finanzas.

### 4.5 Criterios de aceptación

- [ ] Un pago de $90.000 aprobado hoy suma $90.000 hoy. Pendientes y rechazados no suman.
- [ ] Un pago de $60.000 de ayer devuelto hoy deja ayer en +$60.000 y hoy en −$60.000.
- [ ] Un pago a las 23:30 de Bogotá cuenta en ese día, no en el siguiente.
- [ ] Planes + citas = bruto. La suma de la serie = neto del periodo.
- [ ] La suma del CSV = el neto del resumen con los mismos filtros de fecha.
- [ ] En modo real no aparece ningún pago con `es_prueba = TRUE`.
- [ ] Cliente y Personal reciben 403, sin sesión 401, y un rango inválido 400.
- [ ] Un nombre de mascota como `=1+1` sale neutralizado en el CSV.
- [ ] Un plan con una visita cancelada recupera el uso en Planes vendidos; con «Cliente ausente» lo pierde.
- [ ] Una visita pagada con «Cliente ausente» sigue sumando en el neto.

## 5. PR 2: Profesionales

### 5.1 Migración `NNN_produccion_profesional.sql`

Aditiva e idempotente. Toda tabla nueva lleva `ENABLE ROW LEVEL SECURITY`; lo verifica `tests/security.test.js`.

**`personal`**: nueva columna `porcentaje_pago NUMERIC(5,2) NULL`, entre 0 y 100.

**`suscripcion_valor`**: congela el valor de cada servicio al comprar, porque editar un plan reescribe `plan_servicio`.

| Campo | Tipo |
|---|---|
| `id_suscripcion`, `id_servicio` | PK compuesta, FK |
| `cantidad` | INTEGER > 0 |
| `valor_lista` | NUMERIC(12,2) |
| `valor_unitario` | NUMERIC(12,2) |

**`liquidacion`**: un pago registrado a un profesional.

| Campo | Tipo |
|---|---|
| `id_liquidacion` | SERIAL PK |
| `id_personal` | FK, NOT NULL |
| `desde`, `hasta` | DATE, `hasta >= desde` |
| `total` | NUMERIC(12,2) ≥ 0 |
| `medio_pago`, `nota` | VARCHAR |
| `es_prueba` | BOOLEAN |
| `fecha_registro` | TIMESTAMPTZ, servidor |
| `id_registra` | FK a `usuario` |

**`produccion`**: una fila por visita realizada o con cliente ausente.

| Campo | Tipo |
|---|---|
| `id_cita` | PK y FK |
| `id_personal`, `id_servicio` | FK |
| `fecha` | DATE, la de la cita |
| `tipo` | `realizada` o `ausencia` |
| `origen` | `individual`, `plan` o `sin_cobro` |
| `valor_lista`, `valor_producido` | NUMERIC(12,2) ≥ 0 |
| `porcentaje` | NUMERIC(5,2) NULL |
| `monto_profesional` | NUMERIC(12,2) NULL |
| `es_prueba` | BOOLEAN |
| `id_liquidacion` | FK NULL; `NULL` significa «por pagar» |

Índices en `(id_personal, fecha)` y parcial por `id_personal` donde `id_liquidacion IS NULL`.

### 5.2 Captura

1. `crearCheckout`: en la misma transacción que crea la suscripción, inserta `suscripcion_valor`. Si la suma de lista es 0, no insertes filas.
2. `cambiarEstado` en `citas.service.js`: al pasar a `Realizada`, o a `No atendida` con motivo `Cliente ausente`, inserta `produccion` **dentro de la transacción existente**, con `ON CONFLICT (id_cita) DO NOTHING`.
3. La regla vive en una sola función, `registrarProduccion(client, idCita)`, en `finanzas/produccion.js`.
4. Si el administrador hace una excepción o corrige el motivo, recalcula la fila en la misma transacción. Si ya se le pagó al profesional, responde 409 y explica que ese pago debe ajustarse por fuera.
5. Si falta `suscripcion_valor` (compras anteriores), calcula con el plan actual. Si el servicio no está en él, usa `sin_cobro`.
6. Script idempotente `npm run finanzas:rellenar`, que llama a la misma función para las visitas `Realizada` anteriores. Debe avisar que usa precios actuales.

### 5.3 API

| Método y ruta | Uso |
|---|---|
| `GET /finanzas/profesionales?desde&hasta` | Tabla comparativa |
| `GET /finanzas/profesionales/:id?desde&hasta` | Detalle visita por visita |
| `GET /finanzas/liquidaciones?id_personal` | Historial de pagos |
| `POST /finanzas/liquidaciones` | Registra un pago: `id_personal`, `desde`, `hasta`, `medio_pago`, `nota`, `total_esperado` |
| `PATCH /personal/:id` | Acepta también `porcentaje_pago` |

- La tabla trae por profesional: realizadas, canceladas, clientes ausentes, inasistencias del profesional, producido, calificación promedio con su cantidad, porcentaje, ganado en el periodo y **saldo total por pagar**. Incluye inactivos con actividad o saldo.
- El saldo por pagar no depende del filtro de fechas; rotúlalo así.
- Agrega citas, producción y calificaciones por separado antes de unirlas. Un `JOIN` directo duplicaría montos.
- **Liquidar:** bloquea con `FOR UPDATE` las filas sin liquidar del rango, calcula el total en el servidor y las enlaza. Responde 409 si difiere de `total_esperado`, y 422 si no hay filas o alguna tiene el monto en `NULL`.
- Las visitas `sin_cobro` no bloquean la liquidación.
- Amplía `/finanzas/resumen` con `producido` y `por_prestar`: valor de planes vigentes menos lo ya producido de cada uno, nunca menor que 0.

### 5.4 Web

- Cuarta pestaña, **Profesionales**: tabla comparativa y detalle por persona.
- Campo «Porcentaje de pago» en el formulario de `PersonalAdmin.tsx`, con la ayuda «Se aplica al valor de la visita ya con el descuento del plan. Los cambios rigen para las próximas visitas».
- Botón «Registrar pago» con diálogo que muestra persona, periodo, número de visitas y total. Aclara: «Solo queda registrado; la app no transfiere dinero».
- Alertas para profesionales sin porcentaje y para visitas realizadas sin cobro, con enlace a cada cita.
- Canceladas se muestra como dato neutro: no se sabe si canceló el cliente o el equipo.
- El profesional **no** ve esta información en su propia área en esta versión.

### 5.5 Criterios de aceptación

- [ ] Consulta individual de $60.000 al 60 % → producido $60.000, a pagar $36.000.
- [ ] Consulta de Plan Básico al 60 % → producido $49.090,91, a pagar $29.455.
- [ ] Todas las unidades de un plan suman lo pagado, con tolerancia de $1.
- [ ] Editar precio, plan o porcentaje no cambia visitas ya realizadas.
- [ ] Editar los servicios de un plan no cambia el valor de compras anteriores.
- [ ] Marcar `Realizada` dos veces en paralelo crea una sola fila.
- [ ] Dos liquidaciones simultáneas no pagan dos veces la misma visita.
- [ ] Si falla el registro de producción, la cita no queda `Realizada`.
- [ ] Un profesional con varias visitas y calificaciones no muestra montos duplicados.
- [ ] «Cliente ausente» en consulta individual, al 60 % → producido $60.000, a pagar $36.000 y sin devolución.
- [ ] «Cliente ausente» en consulta de Plan Básico, al 60 % → a pagar $29.455.
- [ ] «Profesional no asistió» → producido $0 y pago $0.
- [ ] Una excepción antes de liquidar deja la visita en $0; después de liquidar responde 409.
- [ ] Una visita `sin_cobro` aparece en la alerta y vale $0.

## 6. Pruebas

- **API:** `tests/finanzas.test.js` y `tests/finanzas_profesionales.test.js`, con Vitest y Supertest. Usa la pasarela simulada y los helpers existentes.
- La suite comparte base de datos: usa fechas propias y aisladas, o compara diferencias antes/después. No afirmes totales globales.
- No cambies el seed: otras pruebas dependen de él.
- **Datos para revisar a mano:** script `npm run finanzas:demo`, solo contra base local mediante `scripts/guard.js`, que cree compras, devoluciones y visitas de varias fechas.
- **E2E:** `apps/web/e2e/finanzas.spec.ts`. PR 1: comprar un plan, verlo en Finanzas, filtrar y descargar el CSV. PR 2: definir porcentaje, realizar una visita, registrar un cliente ausente y registrar el pago.
- Revisa a 360 px y en escritorio, en tema claro y oscuro, solo con teclado.

Antes de cada PR:

```bash
cd apps/api && npm test
cd ../web && npm run lint && npm run build && npm run e2e
```

`npm test` borra y recrea el esquema de la base configurada: confirma que `DATABASE_URL` sea local.

## 7. Documentación

Actualiza en cada PR: `specs/api-contract.md`, `specs/data-model.md`, `specs/tasks.md`, la tabla de endpoints de `README.md`, `apps/web/specs/00-frontend.md` y `DEPLOYMENT.md`.

En `DEPLOYMENT.md`, indica el orden de lanzamiento, que ejecuta el propietario:
1. Aplicar la migración y volver a ejecutar `db/security/02_supabase_app_role.sql`.
2. Desplegar la API y luego la web.
3. Solo en PR 2: definir porcentajes y después ejecutar `npm run finanzas:rellenar`.

## 8. Entrega de cada PR

Incluye en la descripción: qué cambió, capturas de cada pestaña en móvil y escritorio, resultado de las pruebas, pasos de despliegue y desviaciones de este plan. Déjalo abierto para revisión del propietario.

## 9. Segunda etapa (no implementar ahora)

- Registro de gastos por fecha, categoría, valor y nota.
- Comisión de Wompi por transacción.
- Ganancia = neto cobrado − comisión de la pasarela − pagos a profesionales − gastos.
- Registro de cobros en efectivo para citas creadas por el administrador.
- Valor fijo por servicio como alternativa al porcentaje.

## 10. Prompt para iniciar

**PR 1**

> Lee PLAN_FINANZAS.md completo e implementa solo el PR 1 (sección 4), desde main con los PR A y B de INFORME_QA_PETCARE.md integrados, respetando las secciones 0, 3, 6, 7 y 8. Antes de escribir código, verifica las referencias contra el repo y muéstrame la lista de archivos que vas a crear o modificar, y cualquier contradicción que encuentres. Espera mi aprobación. Después trabaja en la rama feat/finanzas-ingresos y abre el PR sin integrarlo.

**PR 2**, cuando estén integrados el PR 1 y el PR A de QA

> Lee PLAN_FINANZAS.md completo e implementa solo el PR 2 (sección 5), desde main actualizado y con las mismas condiciones. Cuando el cliente está ausente, al profesional se le paga su porcentaje normal (sección 3.6). Trabaja en la rama feat/finanzas-profesionales.
