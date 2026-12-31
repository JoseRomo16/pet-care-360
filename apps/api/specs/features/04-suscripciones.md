# Feature: Suscripciones y pago (RF-05, RF-11)

## Objetivo
El cliente contrata un plan para una de sus mascotas. La contratación crea la
suscripción y registra el pago de forma atómica.

## Entidades
SUSCRIPCION (FK id_mascota, id_plan) y PAGO (FK id_suscripcion).

## Endpoints
`POST /pagos/checkout`, `GET /pagos`, `GET /pagos/:referencia`, `POST /pagos/webhook/wompi`,
`POST /pagos/:referencia/simular` (solo desarrollo), `GET /suscripciones`.
(`POST /suscripciones` se retiró: una suscripción ya no se activa sin confirmación de la pasarela.)

## Arquitectura de pagos (migración 008)
Capa agnóstica `src/modules/pagos/` con adaptadores en `pasarelas/`: `simulada` (solo
`NODE_ENV != production`; en producción el arranque falla si `PAGOS_PROVEEDOR` no es `wompi`) y `wompi`.

## Reglas
- Checkout: la mascota debe ser del cliente (404) y el plan `Activo` (422).
- Se crean en una transacción SUSCRIPCION `Pendiente` y PAGO `Pendiente` con `referencia` única
  (`PC-<16 hex>`), `valor = PLAN.precio`, `expira_en` (60 min por defecto). Respuesta: parámetros de
  checkout (llave pública, referencia, monto en centavos, COP, firma de integridad SHA256 calculada en el servidor).
- **Solo la pasarela aprueba.** El retorno del navegador nunca activa nada: el webhook (o la consulta
  servidor-a-servidor a Wompi con la llave privada) llama a un único camino `aplicarResultado`:
  firma/checksum verificado en tiempo constante, evento idempotente (`pago_evento` único por checksum),
  referencia y monto/moneda deben coincidir, estados finales no retroceden (excepción: pago vencido
  localmente que la pasarela aprobó después).
- `APPROVED` → PAGO `Aprobado`, SUSCRIPCION `Activa` (`fecha_inicio` = hoy, `fecha_fin` = + vigencia).
  `DECLINED|VOIDED|ERROR` → PAGO `Rechazado`, SUSCRIPCION `Cancelada`. `PENDING` (p. ej. PSE) → sigue `Pendiente`.
- Enlace vencido sin transacción en curso → `Rechazado` con `estado_pasarela = EXPIRED`.
- Doble envío: mismo cliente, mascota y plan con pago pendiente vigente **sin transacción** → se devuelve el mismo pago (201).
- **Sin plan duplicado:** si la mascota ya tiene ese plan utilizable (`Activa`, `fecha_fin >= hoy` **y con al menos una unidad por usar**), o hay un pago `Pendiente`
  vigente con transacción ya en curso en la pasarela, el checkout responde **409 `PLAN_YA_ACTIVO`** y no crea nada.
  Un plan **agotado o vencido** sí se puede volver a comprar (el mismo u otro); al aprobarse, el anterior se cierra.
  «Hoy» es la fecha en America/Bogota (también para `fecha_inicio`/`fecha_fin`).
- **Cambio de plan:** comprar un plan DISTINTO para la misma mascota está permitido. Al aprobarse ese pago
  (misma transacción y bloqueo por mascota que `aplicarResultado`), la suscripción `Activa` anterior de la mascota pasa a
  `Cancelada` (`Vencida` si ya había pasado su `fecha_fin`). Pago rechazado/vencido/pendiente no toca el plan anterior.
  Reglas por defecto (a confirmar por el dueño): sin prorrateo, sin reembolso, los usos restantes se pierden.
- `GET /suscripciones` devuelve además el estado **efectivo** (ver «Consumo del plan»); `usos_incluidos` (suma de `plan_servicio.cantidad_incluida`) y `usos_restantes`
  (por servicio: incluido − citas vinculadas a la suscripción no `Cancelada`/`No atendida`, mínimo 0, sumado).

## Escenarios de aceptación
- **CP-04** checkout → pago/suscripción Pendientes → confirmación → Aprobado/Activa con `fecha_fin` correcta.
- Mascota ajena → 404; plan inactivo → 422; nada se crea.
- Webhook con firma inválida → 401 y sin cambios; repetido → idempotente; monto distinto → no aprueba.
- Mismo plan activo → 409 `PLAN_YA_ACTIVO`; otro plan aprobado → el anterior queda `Cancelada`; rechazado → el anterior sigue `Activa`.
- Pago `PENDING` no se vence por tiempo; luego `DECLINED` lo rechaza y cancela la suscripción.
- Un cliente no ve pagos ajenos (404).

## Modo de pago (de prueba o real)
- Un plan solo sirve en el modo en que se pagó: `pago.es_prueba` de su pago `Aprobado` = modo activo. Sin pago aprobado en ese modo no
  se puede agendar ni reprogramar con él (422 `SUSCRIPCION_INVALIDA`) ni ampliar su vigencia; `GET /suscripciones` no lista las de otro modo.
- Un plan o un pago en curso del otro modo no produce `PLAN_YA_ACTIVO`, y aprobar un pago solo cierra planes del mismo modo.
- No se borra ni se cancela nada: al volver al modo anterior el plan sirve de nuevo. Las citas ya agendadas siguen en la agenda y la
  administración puede cancelarlas.
- Las cuatro llaves `WOMPI_*` deben ser del mismo ambiente o la API no arranca (un prefijo desconocido solo advierte).

## Consumo del plan (migración 012+)
El cliente puede **usar su plan o pagar cada atención por separado**; el plan debe salir más barato (la API calcula el ahorro:
`GET /planes`, `GET /catalogo/publico` incluyen `valor_por_separado`, `ahorro`, `ahorro_pct` y por servicio `valor_lista` y
`equivale_a` = precio del plan × precio de lista / suma de precios de lista; es un reparto, no un precio aparte).
- `POST /citas` con `id_suscripcion` consume una unidad **del servicio de la cita** y valida, con `SELECT … FOR UPDATE` de la
  suscripción dentro de la transacción de reserva (después del bloqueo de agenda del día): la suscripción es de la mascota
  (422 `SUSCRIPCION_INVALIDA`), está `Activa` y no venció (422 `PLAN_VENCIDO`: «Tu plan … venció el …»), la cita cae
  `<= fecha_fin` (422 `PLAN_FUERA_DE_VIGENCIA`), el servicio está en `plan_servicio` (422 `SERVICIO_FUERA_DEL_PLAN`) y quedan
  unidades (422 `PLAN_SIN_USOS`). Usadas = citas de esa suscripción y servicio con estado distinto de `Cancelada`/`No atendida`:
  **cancelar o «No atendida» devuelve la unidad** (se deriva, no hay contador que reponer).
- `PATCH /citas/:id/reprogramar` de una cita cubierta por plan: la nueva fecha no puede pasar de `fecha_fin` (422 `PLAN_FUERA_DE_VIGENCIA`).
- `GET /suscripciones` añade `estado_efectivo` (`Vigente | Agotado | Vencido | Pendiente | Cancelada`),
  `usos_por_servicio[{id_servicio,nombre,incluidos,usados,restantes}]` y `vigencia_restante_dias`. `Agotado` = todos los servicios sin unidades;
  `Vencido` = estado `Vencida` o `fecha_fin` pasada.
- Un cliente **no puede** crear una cita sin plan con `POST /citas` (409 `PAGO_REQUERIDO`): paga con `POST /pagos/checkout-cita`.

## Compra individual de una atención (migración 012)
`POST /pagos/checkout-cita` (Cliente): mismos datos que reservar (sin `id_suscripcion`) + `medio_pago`. En una transacción (mismos bloqueos
y reglas de horario que `POST /citas`) crea la cita `Pendiente de pago` (**retiene el horario**) y un PAGO `Pendiente` por
`servicio.precio_base` con `id_cita` (el CHECK `pago_objeto_unico` exige suscripción XOR cita), `expira_en` = `PAGOS_EXPIRA_MIN`.
Responde `{ pago, cita, checkout }`. Orden de bloqueos: reservas del usuario (`pg_advisory_xact_lock('reservas:<id>')`) → agenda del día → suscripción; el tope de 3 reservas no se salta con solicitudes simultáneas. Doble envío (misma mascota/servicio/profesional/fecha/hora) reutiliza el pago; máximo 3 reservas por pagar por cliente (409 `DEMASIADAS_RESERVAS_PENDIENTES`).
- `aplicarResultado` (único camino de aprobación, idempotente): `Aprobado` → cita `Programada` y **solo entonces** salen los avisos de cita programada;
  `Rechazado` → cita `Cancelada` con `cita.motivo_cancelacion = «Pago rechazado: horario liberado»` (los motivos del sistema —rechazado, vencido, aprobado tarde— van **solo** en `motivo_cancelacion`; `cita.observaciones` son las indicaciones del cliente y no se tocan). Aprobación tardía (tras vencer, o con el horario ya iniciado): se recupera el horario si sigue libre y no ha empezado; si no,
  la cita queda `Cancelada` (`motivo_cancelacion` «devolución pendiente») y se crea una devolución `Pendiente manual` por lo pagado (idempotente; el dinero nunca se pierde en silencio).
- **Retomar un pago sin terminar** (`POST /pagos/:referencia/checkout`, Cliente dueño): el pago `Pendiente`, vigente y **sin** `id_transaccion` vuelve a dar su `checkout` firmado (`checkoutDe`, la firma se regenera con la misma referencia, monto y `expira_en`); no crea otro pago, otra cita ni otra suscripción, y sirve para citas y planes. `GET /pagos` y `GET /pagos/:referencia` traen `reanudable` e `id_transaccion`. Con transacción en curso (PSE) → 409 `PAGO_EN_PROCESO`; vencido, aprobado, rechazado, devuelto o de otra pasarela → 422 `PAGO_NO_PENDIENTE`; ajeno → 404. La web (`/cliente/pagos/:referencia`) muestra «Tu pago está pendiente» + hora límite + «Continuar al pago» sin transacción, y «Estamos confirmando tu pago» solo si ya hay transacción o el cliente vuelve de Wompi con `?id=`.
- `GET /citas/:id` añade `cancelada_por_pago` (la reserva se canceló por el pago: nunca estuvo `Programada`; la web no marca ese paso) junto con `motivo_cancelacion`.
- Liberación de reservas vencidas (`liberarReservasVencidas`): perezosa (disponibilidad, reservar, listar/consultar pagos y citas del cliente) y en el procesador
  de `POST /internal/recordatorios` (`reservasLiberadas`). Un pago con transacción en curso conserva el horario hasta resolverse.
- Las citas `Pendiente de pago` no salen en la agenda del personal ni en el listado del administrador (salvo `?estado=Pendiente de pago`), ni generan
  recordatorios, avisos «en camino», calificaciones ni historial; sí bloquean la disponibilidad.
- El **administrador** puede crear la cita de un cliente con `POST /citas` sin cobro ni plan (queda `Programada`).

## Devoluciones (migración 013)
Cancelar una cita `Programada`/`Confirmada` **pagada individualmente** crea (en la misma transacción, bajo `FOR UPDATE` de la cita) una DEVOLUCION por el valor
pagado (`id_pago` UNIQUE: una por pago). Una cita cubierta por plan no genera devolución (la unidad vuelve sola); tampoco la `Pendiente de pago`
(no se cobró), `Realizada`/`No atendida` ni `reprogramar`. Política vigente: el cliente solo cancela hasta `CITA_CANCELAR_ANTELACION_MIN` (120) antes y entonces siempre se devuelve; el equipo que cancela antes de la visita → siempre devuelve.
- `metodo = pasarela` (Wompi + tarjeta + transacción): tras confirmar la cancelación se intenta la **anulación** `POST /v1/transactions/{id}/void` (llave privada);
  **La respuesta al «anular» no decide.** En pruebas con Wompi (sandbox), la llamada respondió con la transacción aún en `APPROVED` y un segundo después la transacción estaba en `VOIDED`
  (sin evento por webhook minutos después). Por eso, si la respuesta no dice `VOIDED`, o la llamada se corta (tiempo agotado, red, 5xx), se consulta `GET /v1/transactions/{id}` (hasta 3 veces,
  con una pausa corta) comprobando que `reference` y `amount_in_cents` sean los del pago: `VOIDED` → `Procesada`, pago `Reembolsado` y **un** correo; aún no → `Solicitada` (en proceso, con nota);
  `Fallida` solo si Wompi **rechaza** el «anular» (4xx) o la transacción no coincide con el pago. Un evento `VOIDED` posterior también la cierra (idempotente).
  Sin transacción de base de datos abierta mientras se espera a Wompi; los cambios de estado son cortos, bloquean pago y devolución en el orden del webhook y están condicionados al estado:
  una `Procesada` no retrocede y dos procesos a la vez no la cierran dos veces. En el mismo proceso, una segunda orden idéntica no repite el «anular».
  **Conciliación** (`procesarRecordatorios` → `conciliarAnulaciones`): cada ejecución consulta (nunca anula) hasta 10 devoluciones `pasarela` `Solicitada`/`Fallida` (primero las `Solicitada`, sin límite de antigüedad, y las `Fallida` de los últimos 30 días solo en el cupo que sobre; en orden aleatorio dentro de cada grupo para que unas pocas sin respuesta no se lleven todas las pasadas; y solo pagos del modo activo (`pago.es_prueba`)) y cierra las que Wompi ya tiene en `VOIDED`;
  una `Solicitada` sin confirmar pasados 60 min (`PLAZO_ANULACION_MIN`) se marca como «segunda revisión» (la nota lleva la hora) y, si una ejecución posterior (≥ 25 min después, lo exige el `UPDATE`) sigue sin confirmarla, pasa a `Fallida` para que el administrador la vea (cada intento de anulación reemplaza esa nota y la conciliación solo actúa sobre la nota que vio: el plazo cuenta desde el último intento). Si Wompi responde 404 se sigue el mismo plazo y la nota dice que la transacción no existe; tiempo agotado, red, 429 o 5xx no cambian el estado. Un fallo aquí no detiene los recordatorios.
  «Reintentar anulación» consulta primero y, si ya está `VOIDED`, la cierra sin enviar otro «anular». «Marcar como devuelta» en un pago de tarjeta por Wompi consulta primero: si ya está `VOIDED` la cierra y avisa
  que Wompi ya devolvió el dinero; si Wompi no responde, no la marca (503 `PASARELA_NO_RESPONDE`), y si responde que la transacción no existe tampoco (422 `TRANSACCION_NO_ENCONTRADA`).
  **Cierre verificado** (`PATCH /devoluciones/:id/cierre-verificado`): la salida de una `Fallida` que Wompi no puede confirmar (404 o transacción que no coincide, consultado en ese momento). Exige `confirmo: true` (revisó el panel y el cliente recibió su dinero una sola vez) y una nota. Nunca con `Solicitada`, con una anulación en curso ni si Wompi no respondió. «Reintentar anulación» no envía el «anular» cuando la consulta previa da 404 o no coincide.
  **Modo de prueba y modo real:** lista, resumen y acciones de devoluciones solo tocan pagos del modo activo (`pago.es_prueba`); cancelar una cita pagada en el otro modo crea una devolución `manual` sin llamar a Wompi, y un pago pendiente del otro modo no se retoma.
  **Sin doble devolución entre procesos:** justo antes de pedir el «anular», la devolución se reclama con un `UPDATE` condicionado a `Solicitada`/`Fallida` (si el administrador la cerró a mano entre tanto, no se pide nada a Wompi) y «Marcar como devuelta» se niega (409 `DEVOLUCION_EN_PROCESO`) mientras la devolución de tarjeta esté `Solicitada`: `Solicitada` es el marcador de «anulación en curso», sin columnas nuevas. Si aun así Wompi anula un cobro ya devuelto a mano, queda el evento `security.devolucion_anulada_tras_cierre_manual` en los logs.
  La documentación de Wompi solo confirma el endpoint y que aplica a tarjetas en ciertos estados; el cuerpo, el plazo y el parcial no están documentados.
  (Antes: cualquier respuesta sin `VOIDED` pasaba a `Fallida` y se podía devolver el dinero dos veces.)
- `metodo = manual` (PSE, simulada, etc.): `Pendiente manual`. El administrador la cierra con `PATCH /devoluciones/:id/devuelta { nota }`.
- Admin: `GET /devoluciones[?estado]`, `GET /devoluciones/resumen`, `PATCH /devoluciones/:id/devuelta`, `POST /devoluciones/:id/reintentar` (solo `pasarela` en `Fallida`/`Solicitada`).
- Correos transaccionales al cliente (siempre): `devolucion_solicitada` y `devolucion_procesada`.

## Planes anuales y precio del Integral (migración 015)
- Catálogo oficial: Básico $90.000 (30 días), Integral $330.000 (90 días; antes $240.000), **Básico Anual** $918.000 (365 días) e
  **Integral Anual** $1.122.000 (365 días). Los anuales son **pago único, sin renovación automática** (no hay cobros recurrentes) y traen
  12 veces el Básico y 4 veces el Integral (`plan_servicio` × 12 / × 4); su precio es el de esas veces con 15 % menos.
- `plan.periodo` (`Periodo` | `Anual`) e `id_plan_base` (el plan por periodo del que el anual es versión) se exponen en `GET /planes` y
  `GET /catalogo/publico` (campos nuevos: compatible hacia atrás).
- **Compras existentes:** la migración no modifica `suscripcion` ni `pago`. El precio pagado vive en `pago.valor`, la vigencia en
  `suscripcion.fecha_inicio/fecha_fin` (la activación conserva la duración fijada al crear el checkout, aunque el plan cambie después) y el
  consumo se deriva de `plan_servicio`, cuyas cantidades del Básico y del Integral **no cambian**. Los anuales son filas nuevas.
- Si en el futuro se cambian las **cantidades** de un plan con suscripciones vigentes, el consumo (que lee `plan_servicio` en vivo) cambiaría
  para ellas: en ese caso crea un plan nuevo y marca el viejo `Inactivo` en vez de editarlo.

## Cobertura, anticipación y traslado (QA PR B)
- `POST /pagos/checkout` (planes) solo valida la **ciudad del perfil** del cliente contra `CIUDADES_COBERTURA`: sin cobertura → 422 `CIUDAD_SIN_COBERTURA` y no se crea suscripción ni pago. No exige anticipación (un plan no tiene horario).
- `POST /pagos/checkout-cita` valida ciudad de la visita y anticipación mínima **antes** de cobrar (422 y no se crea cita ni pago).
- Pago aprobado tarde (`aplicarACita`): el horario retenido puede haberse perdido. Se vuelve a comprobar solo la **ocupación con traslado** (no la anticipación mínima); si ya no está libre, la cita se cancela y se mantiene la devolución de siempre.

## Inasistencia y consumo (migración 016, QA PR A)
Una visita «No atendida» por **Cliente ausente** consume el uso (el pago individual no se devuelve); por **Profesional no asistió** devuelve el uso o crea la devolución; la excepción del administrador devuelve una sola vez (idempotente por pago). Si el uso vuelve a un plan vencido, la respuesta trae `plan_requiere_extension` y el administrador puede ampliar la vigencia (queda registrado); con `ADMIN_AVISOS_CORREO` se le avisa por correo. La regla de consumo vive solo en `suscripciones/uso.js` (SQL y JS).
