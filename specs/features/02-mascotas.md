# Feature: Mascotas (RF-03)

## Objetivo
El cliente registra y administra las mascotas de su propiedad.

## Entidad
MASCOTA (FK id_usuario → USUARIO).

## Endpoints
`POST /mascotas`, `GET /mascotas`, `GET /mascotas/:id`, `PATCH /mascotas/:id`,
`DELETE /mascotas/:id`.

## Reglas
- `id_usuario` se toma del token, **no** del body (un cliente no registra mascotas
  a nombre de otro).
- `especie ∈ {Canino, Felino, Otro}`, `sexo ∈ {M, H}`.
- `GET /mascotas` devuelve solo las mascotas del usuario autenticado.
- Acceso a `/mascotas/:id` solo si la mascota pertenece al usuario → si no, 404
  (no 403, para no revelar existencia).
- `DELETE` es baja lógica: `estado = Inactiva`; no borra el histórico.
- `estado` inicia en `Activa`; `fecha_registro` la pone el servidor.

## Escenarios de aceptación

**CP-03 — Registrar mascota (feliz)**
- Dado un cliente autenticado
- Cuando `POST /mascotas` con nombre, especie y sexo válidos
- Entonces 201 y la mascota queda asociada al usuario del token.

**Aislamiento entre clientes**
- Dado el cliente A dueño de la mascota M
- Cuando el cliente B hace `GET /mascotas/:idM`
- Entonces 404 `NO_ENCONTRADO`.

**Listado propio**
- Cuando `GET /mascotas`
- Entonces solo aparecen las mascotas del usuario autenticado.

**Validación**
- `especie` fuera del dominio → 400 `VALIDATION_ERROR`.
