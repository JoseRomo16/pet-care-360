# Feature: Suscripciones y pago (RF-05, RF-11)

## Objetivo
El cliente contrata un plan para una de sus mascotas. La contratación crea la
suscripción y registra el pago de forma atómica.

## Entidades
SUSCRIPCION (FK id_mascota, id_plan) y PAGO (FK id_suscripcion).

## Endpoints
`POST /suscripciones`, `GET /suscripciones`.

## Reglas
- La mascota debe pertenecer al cliente autenticado → si no, 404.
- El plan debe estar `Activo` → si no, 422.
- `fecha_inicio = hoy`; `fecha_fin = fecha_inicio + PLAN.vigencia_dias`.
- `SUSCRIPCION.estado = Activa`.
- El `PAGO` se crea con `valor = PLAN.precio`, `medio_pago` del body
  (`Tarjeta|PSE|Efectivo|Otro`) y `estado = Aprobado` (simulado; la pasarela real
  es fuera de alcance). `id_cita` queda nulo.
- **Atomicidad:** suscripción y pago se insertan en la **misma transacción**; si
  algo falla, no queda ninguno de los dos.
- `GET /suscripciones` devuelve las suscripciones de las mascotas del usuario.

## Escenarios de aceptación

**CP-04 — Contratar plan + pago (feliz)**
- Dado un cliente con una mascota registrada y un plan activo
- Cuando `POST /suscripciones` con `id_mascota`, `id_plan`, `medio_pago`
- Entonces 201, se crea una SUSCRIPCION Activa con `fecha_fin` correcta y un PAGO
  Aprobado por el precio del plan, ambos en una transacción.

**Mascota ajena**
- Cuando el `id_mascota` no es del cliente
- Entonces 404 `NO_ENCONTRADO` y no se crea nada.

**Plan inactivo**
- Cuando el plan está `Inactivo`
- Entonces 422 y no se crea nada.

**Fallo de pago no deja suscripción huérfana**
- Dado un fallo al insertar el PAGO
- Entonces se revierte la SUSCRIPCION (rollback); el cliente no queda suscrito.
