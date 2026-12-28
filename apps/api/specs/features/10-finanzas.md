# Feature 10 · Finanzas del administrador (RF-13) — PR 1: ingresos · PR 2: profesionales

## Objetivo
Que el administrador sepa, sin salir de la app, cuánto entró, cuánto se devolvió, qué pagos y devoluciones componen esa
cifra y quién compró cada plan. Es **control interno**: no reemplaza contabilidad formal ni facturación electrónica.
Solo rol Administrador (`requireAuth` + `requireRole('Administrador')`); Cliente y Personal reciben 403, sin sesión 401.
Todo vive en `src/modules/finanzas/` y se monta en `/api/v1/finanzas`.

## Dos medidas que nunca se mezclan
- **Cobrado:** dinero que entró, por fecha de pago. Es lo único que muestra este PR.
- **Producido:** valor de las visitas realizadas (o con el cliente ausente), por fecha de la cita. Lo trae el PR 2 (profesionales, migración 020).
Un plan anual se cobra un día y se produce durante un año: la interfaz rotula siempre cuál de las dos muestra.

## Reglas
- **Bruto** = suma de `pago.valor` con estado `Aprobado` **o** `Reembolsado`, por `fecha_pago`. Hay que incluir `Reembolsado`:
  al devolver, el pago cambia de estado y, si se omitiera, la devolución se restaría dos veces.
- **Devoluciones** = suma de `devolucion.monto` con estado `Procesada`, por `fecha_proceso`.
- **Neto** = bruto − devoluciones (puede ser negativo en un día).
- Las devoluciones `Solicitada`, `Fallida` y `Pendiente manual` se muestran como **por devolver** y no restan todavía. Es lo que
  hay pendiente **hoy**, no depende del periodo elegido (es una deuda, no un movimiento del periodo).
- `Pendiente` y `Rechazado` nunca suman.
- Si nadie abre la puerta no hay devolución: ese dinero permanece en el neto. Si hay excepción o el profesional no asistió, la
  devolución resta como cualquier otra.
- El neto **no descuenta la comisión de la pasarela** (hoy no se guarda). La interfaz lo dice.
- Una cita que crea el administrador **sin cobro** no tiene pago: no aparece en Finanzas.

## Fechas
- Todo día se calcula en `America/Bogota`: `(fecha_pago AT TIME ZONE 'America/Bogota')::date`; «hoy» sale de `ahoraNegocio()`.
- `desde` y `hasta` (`YYYY-MM-DD`) son inclusivos. **Por defecto:** del día 1 del mes en curso a hoy. Máximo 366 días; `desde > hasta`
  o un rango mayor → 400.
- La semana empieza el lunes (lo usa el selector de la web).

## Pagos de prueba (migración 019)
El sandbox de Wompi genera pagos `Aprobado` iguales a los reales; sin una marca, al pasar a producción se sumarían ventas ficticias.
- `pago.es_prueba BOOLEAN NOT NULL`. La migración marca como **prueba** los pagos que ya existen (el propietario solo ha usado el sandbox) y
  deja `FALSE` como valor por defecto. Volver a ejecutarla no reclasifica nada.
- `env.pagos.modoPrueba` es `true` si el proveedor es `simulada` o si `WOMPI_PUBLIC_KEY` empieza por `pub_test_`.
- `crearCheckout` y `crearCheckoutCita` escriben `es_prueba = env.pagos.modoPrueba`.
- Los reportes muestran **solo los pagos del modo activo** (y las devoluciones de esos pagos). En modo prueba la web avisa: «Estás viendo
  pagos de prueba, no dinero real». Cada respuesta trae `modo_prueba`.
- En producción, cuando el propietario pase a llaves reales (`pub_prod_…`), los pagos de sandbox quedan ocultos solos. Si ya hubo un pago real
  antes de la migración, hay que marcarlo a mano (instrucciones en `DEPLOYMENT.md`); la app no lo hace sola.

## Endpoints (`/api/v1/finanzas`)
| Método y ruta | Filtros | Devuelve |
|---|---|---|
| `GET /resumen` | `desde`, `hasta` | Totales, periodo anterior, serie y desgloses |
| `GET /movimientos` | `desde`, `hasta`, `tipo`, `origen`, `medio_pago`, `estado`, `page`, `limit` | `{ data, meta }` |
| `GET /movimientos.csv` | los mismos, sin paginación | CSV |
| `GET /planes` | `estado`, `id_plan`, `vence_en_dias`, `page`, `limit` | `{ data, meta, por_plan }` |
| `GET /profesionales` | `desde`, `hasta` | Tabla comparativa + `totales` + `alertas` |
| `GET /profesionales/:id` | `desde`, `hasta`, `page`, `limit` | Su fila + sus visitas del periodo una por una |
| `GET /liquidaciones` | `id_personal`, `page`, `limit` | Historial de pagos registrados |
| `POST /liquidaciones` | cuerpo: `id_personal`, `desde`, `hasta`, `medio_pago`, `nota?`, `total_esperado` | Registra un pago |

El **resumen** trae además `producido` (valor de las visitas del periodo) y `por_prestar` (hoy: de los planes vigentes con usos, lo pagado menos lo ya producido de cada uno, sin bajar de 0).

**Resumen:** `desde`, `hasta`, `modo_prueba`; `totales` = `{ bruto, devoluciones, neto, cantidad_pagos, por_devolver }`;
`desglose` = `{ por_origen: { plan, cita }, por_medio: [{ medio_pago, bruto }] }`; `anterior` = los mismos `totales` del periodo previo de igual
duración (más `desde`/`hasta`); `serie` = un punto por día `{ fecha, bruto, devoluciones, neto }` con ceros (`generate_series`); si el rango
supera 92 días, un punto por mes (`granularidad: 'mes'`, `fecha` = primer día del mes). La suma de la serie = el neto del periodo. Planes + citas = bruto.

**Movimientos:** une pagos y devoluciones procesadas. Cada fila: `fecha` (ISO), `tipo` (`pago` | `devolucion`), `origen` (`plan` | `cita`), `concepto`
(nombre del plan o del servicio), `cliente`, `mascota`, `medio_pago`, `estado`, `referencia`, `monto` **con signo** (devolución negativa),
`id_pago`. Orden por fecha descendente con desempate estable (tipo, id). `limit` 50 por defecto, máximo 100; `meta = { page, limit, total }`.
Sin filtro de `estado` muestra solo lo que compone el neto; `Pendiente` y `Rechazado` aparecen únicamente al filtrarlos, usan `fecha_actualizacion` y no suman.

**CSV:** UTF-8 con BOM, separador `;`, montos como números sin formato, máximo 10.000 filas (si se supera, 422 `RANGO_DEMASIADO_GRANDE` y pide acotar).
Defensa contra fórmulas que no depende de cómo el lector parta la celda (Excel usa `;`, pero otros programas parten por `,` y uno que ignore las comillas parte por cualquier separador): los caracteres de control (tabulación, retorno, salto de línea) se vuelven espacios; todo texto va **entre comillas**; si empieza por `=`, `+`, `-` o `@` —aunque haya antes espacios, comillas o apóstrofos— lleva `'` delante, y lo mismo justo después de cada `,` o `;` del texto. Los encabezados son constantes nuestras. No incluye documento, teléfono, dirección ni correo.
La suma de la columna `monto` = el neto del resumen con los mismos filtros de fecha.

**Planes vendidos:** una fila por compra con pago `Aprobado` (del modo activo): cliente, mascota, plan, valor pagado, fecha de pago, vencimiento, estado
efectivo, usos (`usos_incluidos`, `usos_usados`, `usos_restantes`) y `vigencia_restante_dias`. Reutiliza `estadoEfectivo`, `vigenciaRestanteDias` y la regla
de consumo de `suscripciones/uso.js` (una cita cancelada devuelve el uso; «Cliente ausente» sin excepción lo conserva consumido). El estado efectivo
se filtra **antes** de paginar (por eso `meta.total` es exacto). `por_plan` = `[{ id_plan, plan, cantidad, ingresos }]` sobre todas las compras del modo activo.
`vence_en_dias=N` deja las vigentes que vencen dentro de N días.

## Profesionales (PR 2 · migración 020)
Una sola regla —`finanzas/produccion.js`, `registrarProduccion(client, idCita)`— decide qué vale una visita y cuánto le toca al profesional. La llaman, dentro de la
transacción que cierra la cita, `cambiarEstado` (al pasar a `Realizada` o a `No atendida` con motivo «Cliente ausente») y `corregirNoAtendida`; si falla, la cita
**no** queda cerrada.

**Qué produce.** `Realizada` y «Cliente ausente» sin excepción (el profesional hizo el viaje y el cliente no recupera el dinero ni el uso). «Profesional no asistió»,
canceladas y excepciones valen $0 y no tienen fila.
**Cuánto vale (`origen`).** `individual`: lo pagado por esa cita. `plan`: su parte del precio pagado,
`valor_unitario = pagado × precio_base_i / Σ(precio_base_j × cantidad_j)`, **congelada al comprar** en `suscripcion_valor` (editar luego el plan no cambia lo vendido; la API ya
impide cambiar los servicios de un plan con compras). Compras anteriores a la 020 (sin valores congelados): se calcula con el plan actual; si el servicio no está, `sin_cobro`.
`sin_cobro`: sin pago asociado → $0 y alerta. Se guardan 2 decimales; el monto del profesional se redondea a pesos enteros.
**Pago al profesional.** `monto = round(valor_producido × porcentaje / 100)`. El **porcentaje** (`personal.porcentaje_pago`, 0–100 con 2 decimales) y el valor se **congelan** al
registrar la visita. **Sin porcentaje el monto queda `NULL` («sin definir»), nunca $0**: la tabla lo rotula así, no se calcula su pago y no se puede liquidar.
Al definir el porcentaje se completan solo las visitas suyas con monto `NULL` que aún no se pagaron; las demás quedan como se congelaron.
**Correcciones.** Una excepción autorizada o un motivo corregido a «Profesional no asistió» quitan la fila ($0) en la misma transacción; si esa visita ya se pagó al
profesional → 409 `PRODUCCION_LIQUIDADA` y no cambia nada (ese pago se ajusta por fuera).
**Modo.** Cada fila lleva `es_prueba` (el del pago que la originó; `sin_cobro`, el modo en que se registró) y todo reporte filtra por el modo activo, como el resto de Finanzas.

**Tabla comparativa** (`GET /profesionales`): por persona, `realizadas`, `canceladas` (no distingue quién canceló), `clientes_ausentes`, `inasistencias_profesional` (de la agenda, por
fecha de la cita), `producido`, `ganado` (`null` —«sin definir»— si todas sus visitas del periodo están sin monto, o si no tiene ninguna y tampoco porcentaje: nunca un $0 que en realidad no se puede calcular; igual `saldo.monto` y `por_pagar_periodo.monto`), `visitas_sin_monto`, `visitas_sin_cobro`, `calificacion { promedio, cantidad }`, `porcentaje`,
`saldo { monto, visitas, sin_definir }` (**todo lo no pagado, sin importar el periodo**) y `por_pagar_periodo` (lo que pagaría «Registrar pago» hoy para ese periodo). Incluye inactivos con
actividad o saldo. Citas, producción y calificaciones se agregan por separado antes de unirse (un JOIN directo duplicaría montos). `alertas`: `sin_porcentaje` (activos) y `sin_cobro`
(`total` y las 50 más recientes, con `id_cita`).
**Detalle** (`GET /profesionales/:id`): su fila y cada visita del periodo (`Realizada`, `Cancelada`, `No atendida`) con `tipo`, `origen`, `valor_producido`, `porcentaje`, `monto` (`null` con `tipo` = sin definir) y si ya se pagó.
**Pagos registrados.** `POST /liquidaciones` bloquea con `FOR UPDATE` las visitas sin liquidar del rango, calcula el total en el servidor y las enlaza al pago. 422 `SIN_VISITAS_POR_PAGAR`
(nada que pagar) o `PORCENTAJE_SIN_DEFINIR` (alguna visita sin monto); 409 `TOTAL_CAMBIO` si el total difiere de `total_esperado` (trae `details.total_actual`). Las visitas `sin_cobro` valen $0 y no
bloquean. Dos solicitudes simultáneas no pagan dos veces. `medio_pago`: Transferencia, Efectivo u Otro. **La app solo registra el pago; no mueve dinero.** El profesional no ve nada de esto.

**Visitas anteriores.** `npm run finanzas:rellenar` (simulacro) y `npm run finanzas:rellenar -- --aplicar` crean la producción de las visitas ya hechas con la misma regla; idempotente.
Avisa que las compras de plan sin valores congelados usan los precios y el plan **actuales**. Lo ejecuta el propietario, después de definir los porcentajes; **nunca la automatización**.

## Seguridad
- Solo Administrador; consultas parametrizadas; ningún dato de contacto sensible en CSV ni en los movimientos.
- Los filtros (`tipo`, `origen`, `estado`, `medio_pago`) son listas cerradas (zod `strict`).

## Escenarios de aceptación
- Un pago de $90.000 aprobado hoy suma $90.000 hoy; pendientes y rechazados no suman.
- Un pago de $60.000 de ayer devuelto hoy deja ayer en +$60.000 y hoy en −$60.000.
- Un pago a las 23:30 de Bogotá cuenta ese día, no el siguiente.
- Planes + citas = bruto; la suma de la serie = neto; la suma del CSV = neto.
- En modo real no aparece ningún pago con `es_prueba = TRUE`.
- Cliente y Personal reciben 403; sin sesión 401; un rango inválido 400.
- Un nombre de mascota como `=1+1`, `x,=1+1` o `a,"=1+1,b` sale neutralizado en el CSV, lo lea quien lo lea (probado partiendo la fila con `;`, `,`, tabulación y salto de línea).
- Un plan con una visita cancelada recupera el uso en «Planes vendidos»; con «Cliente ausente» lo pierde.
- Una visita pagada con «Cliente ausente» sigue sumando en el neto.

**PR 2 (profesionales)**
- Consulta individual de $60.000 al 60 % → producido $60.000, a pagar $36.000.
- Consulta del Plan Básico al 60 % → producido $49.090,91, a pagar $29.455; las dos unidades del plan suman lo pagado (tolerancia $1).
- «Cliente ausente»: individual → $60.000 / $36.000 y sin devolución; en el Plan Básico → $29.455. «Profesional no asistió» → $0, sin fila, con devolución.
- Editar porcentaje, precio o contenido del plan no cambia visitas ya realizadas ni compras anteriores.
- Marcar «Realizada» dos veces en paralelo crea una sola fila; si falla el registro, la cita no queda «Realizada».
- Dos liquidaciones simultáneas no pagan dos veces; un total distinto al esperado → 409; sin visitas → 422; con una sin monto → 422.
- Excepción antes de liquidar → $0; después → 409 y nada cambia. Visita `sin_cobro` → $0, aparece en la alerta y no bloquea el pago.
- Varias visitas y calificaciones de un profesional no duplican montos. En modo real no cuentan visitas de prueba.
