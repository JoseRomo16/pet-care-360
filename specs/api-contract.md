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
| GET | `/planes` | JWT | RF-04 | Lista planes activos (incluye servicios del plan). |
| GET | `/planes/:id` | JWT | RF-04 | Detalle de un plan con sus servicios. |
| POST | `/planes` | Administrador | RF-10 | Crea un plan. |
| PATCH | `/planes/:id` | Administrador | RF-10 | Edita/activa/desactiva un plan. |
| GET | `/servicios` | JWT | RF-04 | Lista servicios activos. |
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
| POST | `/citas` | Cliente(dueño) | RF-06 | Programa una cita (estado Programada). Valida solapamiento del personal y `requiere_veterinario`. |
| GET | `/citas` | según rol | RF-07 | Cliente: sus citas. Personal: su agenda. Admin: todas. Filtros `?estado&fecha`. |
| GET | `/citas/:id` | dueño/personal/admin | RF-07 | Detalle, con tratamiento y calificación si existen. |
| PATCH | `/citas/:id/estado` | personal/admin/dueño | RF-07 | Cambia estado según transiciones válidas. |
| POST | `/citas/:id/tratamiento` | Personal(asignado)/Admin | RF-08 | Registra TRATAMIENTO; requiere cita Realizada. |
| POST | `/citas/:id/calificacion` | Cliente(dueño) | RF-12 | Califica (1..5) una cita Realizada; única por cita. |

## Transiciones de estado de CITA

```
Programada → Confirmada → Realizada → (Calificación opcional)
Programada → Cancelada
Confirmada → Cancelada | No atendida
```

Transiciones no listadas devuelven 422 `ESTADO_INVALIDO`.

## Códigos de error de negocio

`VALIDATION_ERROR` (400) · `NO_AUTENTICADO` (401) · `SIN_PERMISO` (403) ·
`NO_ENCONTRADO` (404) · `CONFLICTO` (409, p. ej. correo duplicado) ·
`CONSENTIMIENTO_REQUERIDO` · `ESTADO_INVALIDO` · `CITA_SOLAPADA` ·
`REQUIERE_VETERINARIO` · `YA_CALIFICADA` (422).
