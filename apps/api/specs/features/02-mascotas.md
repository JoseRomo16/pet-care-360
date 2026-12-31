# Feature: Mascotas (RF-03)

## Objetivo
El cliente registra y administra las mascotas de su propiedad.

## Entidad
MASCOTA (FK id_usuario → USUARIO).

## Endpoints
`POST /mascotas`, `GET /mascotas`, `GET /mascotas/:id`, `PATCH /mascotas/:id`,
`DELETE /mascotas/:id`, `GET /mascotas/:id/historial`.

## Reglas
- `id_usuario` se toma del token, **no** del body (un cliente no registra mascotas
  a nombre de otro).
- `especie ∈ {Canino, Felino, Otro}`, `sexo ∈ {M, H}`.
- `peso_kg` entre 0,01 y 200 (el mismo máximo de la visita); `fecha_nacimiento` ni futura ni de hace más de 40 años
  (día de America/Bogota). Solo se valida lo que se envía: un dato antiguo fuera de rango se lee y se corrige con `PATCH`.
- `GET /mascotas` devuelve solo las mascotas del usuario autenticado.
- Acceso a `/mascotas/:id` solo si la mascota pertenece al usuario → si no, 404
  (no 403, para no revelar existencia).
- `DELETE` es baja lógica: `estado = Inactiva`; no borra el histórico.
- `estado` inicia en `Activa`; `fecha_registro` la pone el servidor.

## Historial de salud — GET /mascotas/:id/historial
- Lectura: el Cliente dueño, el Administrador y el Personal con una cita suya confirmada, hasta 30 días
  después de la visita (`features/12-historial-medico.md`). Cualquier otro caso (o mascota inexistente) → 404. Las demás rutas de
  `/mascotas` siguen siendo solo de Cliente.
- `tratamientos`: todos los de las citas de la mascota, del más reciente al más antiguo,
  con `fecha` (de la cita), `servicio`, `categoria`, `profesional` y datos clínicos.
- `pesos`: `{ fecha, peso_kg }` ascendente, de los tratamientos con `peso_kg`.
- `vacunas`: tratamientos cuyo `tipo_tratamiento` o servicio contiene "vacun"; solo la
  última aplicación por nombre (`tipo_tratamiento`, o `medicamentos` si el tipo no dice
  "vacuna"). `estado` (hoy en America/Bogota): sin `proximo_control` → `Sin refuerzo`;
  `< hoy` → `Vencida`; `≤ hoy + 30 días` → `Por vencer`; si no `Al día`.
  Forma exacta: `api-contract.md`.
- Desde la migración 022, `vacunas` une lo aplicado en PetCare con lo que informó el propietario; las que no tienen fecha van en `vacunas_sin_fecha`.
- `GET /mascotas/vacunas-pendientes` (solo Cliente, QA P2‑8): las vacunas **vencidas** de sus mascotas `Activa`, con el mismo cálculo del historial
  (la última aplicación de cada vacuna; si se volvió a aplicar con el mismo nombre, la anterior deja de figurar). Una sola consulta para todas las mascotas.
  El Inicio del cliente muestra una tarjeta «Vacuna vencida» por mascota con el botón «Agendar vacunación», que abre Agendar con la mascota y el servicio de vacunación (el primero activo cuyo nombre contiene «vacun») ya elegidos.
- Al registrar una vacunación el profesional **elige la vacuna de una lista** (QA P2‑9): primero las que la mascota ya tiene —con el mismo texto, para que cuenten como la misma—,
  luego una lista corta de comunes por especie (`apps/web/src/lib/vacunas.ts`, editable por el equipo veterinario) y «Otra», que pide el nombre. Lo elegido se guarda en `tipo_tratamiento`, así que la regla de arriba no cambia.
- El seed de demostración da a Firulais (id 1) tres atenciones pasadas: antirrábica
  (refuerzo en 20 días → Por vencer), múltiple (refuerzo hace 10 días → Vencida) y una
  consulta; pesos 11.8 → 12.1 → 12.5.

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

**Historial**
- `GET /mascotas/vacunas-pendientes`: Firulais figura con «Vacuna múltiple» vencida; volver a aplicar la misma vacuna la quita; otro cliente o una mascota inactiva no aparecen; Personal/Admin → 403.
- El dueño de Firulais ve sus vacunas `Vencida` y `Por vencer` y la curva 11.8 → 12.1 → 12.5.
- Otro cliente o un profesional que nunca atendió a la mascota → 404.
