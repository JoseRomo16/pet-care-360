# Feature: Acceso del Personal (RF-07, RF-08 · CP-06, CP-08)

## Objetivo
Que los profesionales (veterinarios, estilistas, etc.) inicien sesión con su propia
cuenta, vean **su** agenda y registren el tratamiento de las citas que atienden. En
v0.1 el Administrador hacía estas acciones en su nombre; esta feature lo corrige.

## Modelo
- `USUARIO.rol` admite `Personal` además de `Cliente` y `Administrador`.
- `PERSONAL.id_usuario` (FK opcional, única → USUARIO) enlaza al profesional con su
  cuenta de acceso. Un PERSONAL sin cuenta sigue pudiendo recibir citas; solo no
  puede iniciar sesión.
- Migración `003_personal_usuario.sql` (no destructiva).
- Las cuentas de Personal **no** se crean por `/auth/register` (que siempre crea
  `Cliente`). En este incremento se crean por seed/SQL; la gestión de personal por el
  Administrador queda para un incremento posterior.

## Autenticación
- Login por el mismo `POST /auth/login`; el JWT lleva `rol = Personal`.
- El `id_personal` **no** viaja en el token: el servidor lo resuelve en cada petición a
  partir de `id_usuario` (`PERSONAL.id_usuario = sub`). Si el usuario tiene rol
  Personal pero no hay ficha enlazada → 403 `SIN_PERMISO`.

## Permisos del rol Personal
| Acción | Permitido |
|--------|-----------|
| `GET /citas` | Sí — solo citas con `id_personal` = el suyo (se ignora cualquier filtro `id_personal` distinto). |
| `GET /citas/:id` | Sí, si la cita le está asignada; si no → 404 (no se revela que existe). |
| `PATCH /citas/:id/estado` | Sí, en citas asignadas: `Programada→Confirmada`, `Programada→Cancelada`, `Confirmada→Realizada`, `Confirmada→No atendida`, `Confirmada→Cancelada`. |
| `POST /citas/:id/tratamiento` | Sí, en citas asignadas y `Realizada`. |
| `POST /citas/:id/en-camino` | Sí, solo en citas asignadas, `Confirmada` y de hoy (exclusivo del Personal). |
| `GET /mascotas/:id/historial` | Sí, si tiene al menos una cita con la mascota; si no → 404. |
| `GET /planes`, `/servicios` | Sí (lectura del catálogo). |
| `POST /citas`, `/citas/:id/calificacion`, `/mascotas`, `/suscripciones` | No → 403. |
| Escritura de catálogo | No → 403. |

El Administrador conserva todas sus acciones sobre citas (supervisión).

## Escenarios de aceptación

**Login de Personal**
- Dado un profesional con cuenta enlazada y Activa
- Cuando `POST /auth/login`
- Entonces 200 y `usuario.rol = Personal`.

**Agenda propia**
- Dadas citas asignadas a dos profesionales distintos
- Cuando el profesional A hace `GET /citas`
- Entonces solo recibe las citas asignadas a A.

**CP-06 — Registrar tratamiento (Personal asignado)**
- Dada una cita asignada al profesional A
- Cuando A la pasa a `Confirmada` y luego `Realizada`, y `POST /citas/:id/tratamiento`
- Entonces 201 y el tratamiento queda ligado a la cita.

**CP-08 — Cita de otro profesional**
- Dada una cita asignada al profesional B
- Cuando A intenta verla, cambiar su estado o registrar tratamiento
- Entonces 404.

**Acciones de cliente prohibidas**
- Cuando un Personal intenta `POST /citas` o `GET /mascotas`
- Entonces 403 `SIN_PERMISO`.
