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
- Doble envío: mismo cliente, mascota y plan con pago pendiente vigente → se devuelve el mismo pago.

## Escenarios de aceptación
- **CP-04** checkout → pago/suscripción Pendientes → confirmación → Aprobado/Activa con `fecha_fin` correcta.
- Mascota ajena → 404; plan inactivo → 422; nada se crea.
- Webhook con firma inválida → 401 y sin cambios; repetido → idempotente; monto distinto → no aprueba.
- Pago `PENDING` no se vence por tiempo; luego `DECLINED` lo rechaza y cancela la suscripción.
- Un cliente no ve pagos ajenos (404).
