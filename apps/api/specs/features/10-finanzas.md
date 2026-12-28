# Feature 10 · Finanzas del administrador (RF-13) — PR 1: ingresos

## Objetivo
Que el administrador sepa, sin salir de la app, cuánto entró, cuánto se devolvió, qué pagos y devoluciones componen esa
cifra y quién compró cada plan. Es **control interno**: no reemplaza contabilidad formal ni facturación electrónica.
Solo rol Administrador (`requireAuth` + `requireRole('Administrador')`); Cliente y Personal reciben 403, sin sesión 401.
Todo vive en `src/modules/finanzas/` y se monta en `/api/v1/finanzas`.

## Dos medidas que nunca se mezclan
- **Cobrado:** dinero que entró, por fecha de pago. Es lo único que muestra este PR.
- **Producido:** valor de las visitas realizadas, por fecha de la cita. Lo trae el PR 2 (profesionales).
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
