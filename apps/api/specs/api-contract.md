# Contrato de la API — PETCARE 360° (v1)

Base URL: `/api/v1`. Todo JSON. Autenticación: `Authorization: Bearer <jwt>`.

## Convenciones

- **Éxito:** recurso (objeto) o colección. Colecciones paginables:
  `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 57 } }`.
- **Error:** `{ "error": { "code", "message", "details?: [] } }`.
- **JWT payload:** `{ "sub": <id_usuario>, "rol": "Cliente|Personal|Administrador" }`,
  expira en `JWT_EXPIRES` (p. ej. `1d`).
- Fechas en ISO-8601. Dinero como número en COP.

## Endpoints del primer incremento

### Auth — `/auth`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/auth/register` | — | RF-01 | Crea USUARIO (rol Cliente). Exige `autoriza_datos=true`. Devuelve usuario + token. |
| POST | `/auth/login` | — | RF-02 | Credenciales → `{ usuario, token }`. |
| GET | `/auth/me` | JWT | RF-02 | Perfil del usuario autenticado. |
| POST | `/auth/forgot-password` | — | RF-02 | `{ correo }` → 200 `{ mensaje }` siempre (no revela si existe). Emite token de un solo uso (30 min). Fuera de producción incluye `token_dev`. |
| POST | `/auth/reset-password` | — | RF-02 | `{ token, contrasena }` → 200 `{ mensaje }`. Token inexistente/usado/vencido → 422 `TOKEN_INVALIDO`. |

| PATCH | `/auth/me` | JWT | RF-02 | Edita `nombres`, `apellidos`, `telefono`, `direccion`, `ciudad` (spec 07 §5). |

`register`, `login`, `forgot-password` y `reset-password` tienen límite estricto
(10 peticiones / 15 min por IP). Spec: `features/01-auth.md`.

### Mascotas — `/mascotas`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/mascotas` | Cliente | RF-03 | Registra mascota del usuario autenticado. |
| GET | `/mascotas` | Cliente | RF-03 | Lista las mascotas del usuario. |
| GET | `/mascotas/:id` | Cliente(dueño) | RF-03 | Detalle de una mascota propia. |
| PATCH | `/mascotas/:id` | Cliente(dueño) | RF-03 | Actualiza datos de la mascota. |
| DELETE | `/mascotas/:id` | Cliente(dueño) | RF-03 | Baja lógica (estado=Inactiva). |

### Catálogo — `/planes`, `/servicios`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/planes` | JWT | RF-04 | Lista planes activos (incluye servicios del plan). Admin con `?todos=true`: también inactivos. |
| GET | `/planes/:id` | JWT | RF-04 | Detalle de un plan con sus servicios. |
| POST | `/planes` | Administrador | RF-10 | Crea un plan. |
| PATCH | `/planes/:id` | Administrador | RF-10 | Edita/activa/desactiva un plan. |
| GET | `/servicios` | JWT | RF-04 | Lista servicios activos. Admin con `?todos=true`: también inactivos. |
| POST | `/servicios` | Administrador | RF-10 | Crea un servicio. |
| PATCH | `/servicios/:id` | Administrador | RF-10 | Edita un servicio. |

### Suscripciones — `/suscripciones`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/suscripciones` | Cliente(dueño) | RF-05, RF-11 | Contrata un plan para una mascota propia: crea SUSCRIPCION + PAGO en una transacción. `fecha_fin` calculada. |
| GET | `/suscripciones` | Cliente | RF-05 | Suscripciones de las mascotas del usuario. |

### Citas — `/citas`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/citas/disponibilidad` | Cliente/Admin | RF-06 | `?id_servicio&fecha` → horarios 08:00–18:00 (paso 30 min) con profesional asignado (spec 07 §1). |
| POST | `/citas` | Cliente(dueño) | RF-06 | Programa una cita (estado Programada). Valida solapamiento del personal y `requiere_veterinario`. |
| GET | `/citas` | según rol | RF-07 | Cliente: sus citas. Personal: su agenda (se ignora `id_personal` ajeno). Admin: todas. Filtros `?estado&fecha&id_personal&id_mascota`. Incluye `mascota`, `especie`, `servicio`, `personal`. |
| GET | `/citas/:id` | dueño/personal asignado/admin | RF-07 | Detalle con `mascota`, `servicio`, `personal`, tratamiento y calificación; Personal/Admin reciben además `cliente` (contacto). Cita ajena → 404. |

### Personal — `/personal` (Administrador)
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/personal` | Administrador | RF-05* | Lista fichas con `tiene_cuenta`. |
| POST | `/personal` | Administrador | RF-05* | Crea ficha y, con `cuenta`, su usuario rol Personal (transacción). |
| PATCH | `/personal/:id` | Administrador | RF-05* | Edita contacto, cargo, tarjeta y estado (sincroniza la cuenta). |

\* Numeración del documento maestro (RF-05 = personal responsable). Spec: `features/07-soporte-frontend.md`.
| PATCH | `/citas/:id/estado` | personal asignado/admin/dueño | RF-07 | Cambia estado según transiciones válidas para el rol. |
| POST | `/citas/:id/tratamiento` | Personal(asignado)/Admin | RF-08 | Registra TRATAMIENTO; requiere cita Realizada. |
| POST | `/citas/:id/calificacion` | Cliente(dueño) | RF-12 | Califica (1..5) una cita Realizada; única por cita. |

## Transiciones de estado de CITA

```
Programada → Confirmada → Realizada → (Calificación opcional)
Programada → Cancelada
Confirmada → Cancelada | No atendida
```

Cliente dueño: solo `→ Cancelada` (desde Programada o Confirmada). Personal asignado y
Administrador: el resto. Transiciones no listadas devuelven 422 `ESTADO_INVALIDO`.
`→ Realizada` solo se permite el día de la cita o después (zona America/Bogota); antes
devuelve 422 `FECHA_NO_ALCANZADA`.
Permisos del rol Personal: `features/06-personal.md`.

## Códigos de error

| Código | HTTP | Cuándo |
|--------|------|--------|
| `VALIDATION_ERROR` | 400 | Cuerpo/params/query no cumplen el esquema zod (incluye campos desconocidos). |
| `NO_AUTENTICADO` | 401 | Sin token, token inválido/expirado o credenciales incorrectas. |
| `SIN_PERMISO` | 403 | Rol sin permiso para la acción. |
| `HTTPS_REQUERIDO` | 403 | Petición sin HTTPS en producción. |
| `CORS_BLOQUEADO` | 403 | Origen fuera de la lista blanca `CORS_ORIGIN`. |
| `NO_ENCONTRADO` | 404 | Recurso inexistente o ajeno (no se revela que existe). |
| `CONFLICTO` | 409 | Unicidad violada (p. ej. correo o documento duplicado). |
| `CONSENTIMIENTO_REQUERIDO` | 422 | Registro con `autoriza_datos != true`. |
| `TOKEN_INVALIDO` | 422 | Token de recuperación inexistente, usado o vencido. |
| `ESTADO_INVALIDO` | 422 | Transición de cita no permitida o acción sobre cita en estado incorrecto. |
| `FECHA_NO_ALCANZADA` | 422 | Se intentó marcar Realizada una cita cuya fecha aún no llega. |
| `CITA_SOLAPADA` | 422 | El personal ya tiene una cita en ese horario. |
| `REQUIERE_VETERINARIO` | 422 | Servicio que exige médico veterinario asignado a otro cargo. |
| `REQUIERE_ESTILISTA` | 422 | Servicio de categoría Estética asignado a quien no es estilista. |
| `SERVICIO_INACTIVO` | 422 | Se agenda un servicio inactivo. |
| `FECHA_INVALIDA` | 422 | Fecha/hora anterior al momento actual (zona America/Bogota). |
| `PERSONAL_NO_DISPONIBLE` | 422 | Se agenda con un profesional Inactivo. |
| `PLAN_INACTIVO` | 422 | Se contrata un plan inactivo. |
| `SUSCRIPCION_INVALIDA` | 422 | Suscripción ajena a la mascota o no activa. |
| `YA_CALIFICADA` | 422 | La cita ya tiene calificación. |
| `REGLA_VIOLADA` | 422 | La BD rechazó la operación por una restricción `CHECK`. |
| `DEMASIADAS_PETICIONES` | 429 | Límite de peticiones superado. |
| `ERROR_INTERNO` | 500 | Error no controlado (sin stack trace en producción). |
