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
- **Sin plan duplicado:** si la mascota ya tiene ese plan `Activa` (y `fecha_fin >= hoy`), o hay un pago `Pendiente`
  vigente con transacción ya en curso en la pasarela, el checkout responde **409 `PLAN_YA_ACTIVO`** y no crea nada.
- **Cambio de plan:** comprar un plan DISTINTO para la misma mascota está permitido. Al aprobarse ese pago
  (misma transacción y bloqueo por mascota que `aplicarResultado`), la suscripción `Activa` anterior de la mascota pasa a
  `Cancelada` (`Vencida` si ya había pasado su `fecha_fin`). Pago rechazado/vencido/pendiente no toca el plan anterior.
  Reglas por defecto (a confirmar por el dueño): sin prorrateo, sin reembolso, los usos restantes se pierden.
- `GET /suscripciones` devuelve `usos_incluidos` (suma de `plan_servicio.cantidad_incluida`) y `usos_restantes`
  (por servicio: incluido − citas vinculadas a la suscripción no `Cancelada`/`No atendida`, mínimo 0, sumado).

## Escenarios de aceptación
- **CP-04** checkout → pago/suscripción Pendientes → confirmación → Aprobado/Activa con `fecha_fin` correcta.
- Mascota ajena → 404; plan inactivo → 422; nada se crea.
- Webhook con firma inválida → 401 y sin cambios; repetido → idempotente; monto distinto → no aprueba.
- Mismo plan activo → 409 `PLAN_YA_ACTIVO`; otro plan aprobado → el anterior queda `Cancelada`; rechazado → el anterior sigue `Activa`.
- Pago `PENDING` no se vence por tiempo; luego `DECLINED` lo rechaza y cancela la suscripción.
- Un cliente no ve pagos ajenos (404).
