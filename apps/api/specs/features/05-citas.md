# Feature: Citas, tratamiento y calificación (RF-06, RF-07, RF-08, RF-12)

## Objetivo
Programar servicios a domicilio, seguir su ciclo de vida, registrar la atención
realizada y permitir que el cliente califique.

## Entidades
CITA (FK id_mascota, id_servicio, id_personal, id_suscripcion?, id_ruta?),
TRATAMIENTO (FK id_cita), CALIFICACION (FK id_cita UQ, id_usuario).

## Endpoints
`POST /citas`, `GET /citas`, `GET /citas/:id`, `PATCH /citas/:id/estado`,
`POST /citas/:id/tratamiento`, `POST /citas/:id/calificacion`.

## Reglas de programación (POST /citas)
- La mascota debe pertenecer al cliente autenticado.
- El servicio debe estar `Activo`.
- Si `SERVICIO.requiere_veterinario = true`, el `id_personal` debe tener
  `cargo = Médico veterinario` → si no, 422 `REQUIERE_VETERINARIO`.
- Si `SERVICIO.categoria = 'Estética'` (baño, peluquería…), el `id_personal` debe tener
  `cargo = Estilista` → si no, 422 `REQUIERE_ESTILISTA`. La disponibilidad solo ofrece
  profesionales del cargo que exige el servicio.
- El personal no puede tener otra cita que se solape en fecha/hora
  (`[hora_inicio, hora_fin)`) → si se solapa, 422 `CITA_SOLAPADA`.
- `hora_fin` se calcula como `hora_inicio + SERVICIO.duracion_min` si no se envía.
- Si se envía `id_suscripcion`, debe ser de la misma mascota y estar `Activa`
  (cita cubierta por plan); si no, es cita particular.
- Estado inicial `Programada`; `direccion_atencion` por defecto la del usuario.

## Ciclo de vida (PATCH /citas/:id/estado)
Transiciones válidas (ver api-contract). Quién puede:
- Cliente dueño: `Programada→Cancelada`, `Confirmada→Cancelada`.
- Personal asignado / Admin: `Programada→Confirmada`, `Confirmada→Realizada`,
  `Confirmada→No atendida`.
- Cualquier otra transición → 422 `ESTADO_INVALIDO`.

## Lectura (GET /citas)
- **Cliente:** solo citas de sus mascotas.
- **Personal:** citas donde es el `id_personal` asignado (su agenda).
- **Administrador:** todas. Filtros opcionales `?estado=&fecha=`.

## Tratamiento (RF-08) — POST /citas/:id/tratamiento
- Solo el Personal asignado (o Admin). Acceso del Personal: ver `06-personal.md`.
- La cita debe estar `Realizada` → si no, 422 `ESTADO_INVALIDO`.
- Crea TRATAMIENTO con tipo, descripción y datos clínicos opcionales.

## Calificación (RF-12) — POST /citas/:id/calificacion
- Solo el Cliente dueño de la mascota de la cita.
- La cita debe estar `Realizada`.
- `puntaje` entero 1..5. Una cita se califica **una sola vez** (UQ) →
  segundo intento 422 `YA_CALIFICADA`.

## Escenarios de aceptación

**CP-05 — Programar cita (feliz):** cliente con mascota propia y servicio activo →
201 con cita `Programada`.

**Servicio que requiere veterinario:** `id_personal` no veterinario → 422
`REQUIERE_VETERINARIO`.

**Servicio de Estética:** `id_personal` que no es estilista → 422 `REQUIERE_ESTILISTA`.

**Solapamiento:** personal con cita que se cruza en horario → 422 `CITA_SOLAPADA`.

**CP-06 — Registrar tratamiento:** cita `Realizada` + personal asignado → 201 y el
tratamiento queda ligado a la cita; si la cita no está `Realizada` → 422.

**CP-07 — Calificar atención:** cita `Realizada` del cliente → 201; segundo intento
sobre la misma cita → 422 `YA_CALIFICADA`.

**CP-08 — Protección por rol:** un cliente no ve ni modifica citas de otro cliente
(404/403 según corresponda).
