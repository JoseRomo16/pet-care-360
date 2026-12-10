# Feature: Catálogo de planes y servicios (RF-04, RF-10)

## Objetivo
Exponer el catálogo de planes y servicios a los clientes y permitir que el
administrador lo gestione.

## Entidades
PLAN, SERVICIO, PLAN_SERVICIO (N:M con `cantidad_incluida`).

## Endpoints
Lectura (cualquier autenticado): `GET /planes`, `GET /planes/:id`, `GET /servicios`.
Gestión (solo Administrador): `POST/PATCH /planes`, `POST/PATCH /servicios`.

## Reglas
- `GET /planes` lista solo planes `Activo`; cada plan incluye su arreglo de
  servicios (`id_servicio`, `nombre`, `cantidad_incluida`).
- `nombre` de plan y de servicio son únicos → duplicado 409 `CONFLICTO`.
- `SERVICIO.requiere_veterinario` se respeta luego al agendar citas.
- Desactivar un plan (`estado=Inactivo`) no elimina suscripciones existentes.
- Solo Administrador escribe; un Cliente que intente POST/PATCH → 403 `SIN_PERMISO`.

## Escenarios de aceptación

**Consulta de planes (cliente)**
- Dado un cliente autenticado
- Cuando `GET /planes`
- Entonces 200 con los planes activos y sus servicios incluidos.

**Gestión restringida**
- Dado un cliente autenticado
- Cuando `POST /planes`
- Entonces 403 `SIN_PERMISO`.

**Crear plan (admin)**
- Dado un administrador
- Cuando `POST /planes` con nombre único, precio y vigencia_dias
- Entonces 201 con el plan creado.

**Asociar servicios a un plan (admin)**
- Cuando se crea/edita un plan con una lista de servicios
- Entonces se persiste en PLAN_SERVICIO con su `cantidad_incluida`.
