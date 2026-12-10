# Feature: Autenticación y cuentas (RF-01, RF-02)

## Objetivo
Permitir que un propietario cree su cuenta con consentimiento de datos e inicie
sesión para obtener un token de acceso.

## Entidad
USUARIO (ver data-model). El rol por defecto en registro es `Cliente`.

## Endpoints
`POST /auth/register`, `POST /auth/login`, `GET /auth/me`,
`POST /auth/forgot-password`, `POST /auth/reset-password` (ver sección
*Recuperación de contraseña*).

## Reglas
- La contraseña se guarda solo como hash bcrypt; nunca se devuelve.
- `correo` y `numero_documento` únicos; duplicado → 409 `CONFLICTO`.
- `autoriza_datos` debe ser `true`; si no → 422 `CONSENTIMIENTO_REQUERIDO`.
- `estado` del usuario inicia en `Activo`. Un usuario `Inactivo` no puede iniciar sesión.
- El token JWT incluye `{ sub, rol }` y expira según configuración.

## Escenarios de aceptación

**CP-01 — Registro con autorización (feliz)**
- Dado un correo no registrado y `autoriza_datos = true`
- Cuando `POST /auth/register` con datos válidos
- Entonces 201, devuelve el usuario (sin `contrasena_hash`) y un `token`.

**Registro sin consentimiento**
- Dado `autoriza_datos = false`
- Cuando `POST /auth/register`
- Entonces 422 `CONSENTIMIENTO_REQUERIDO` y no se crea el usuario.

**Registro con correo duplicado**
- Dado un correo ya registrado
- Cuando `POST /auth/register`
- Entonces 409 `CONFLICTO`.

**CP-02 — Login válido**
- Dado un usuario Activo registrado
- Cuando `POST /auth/login` con correo y contraseña correctos
- Entonces 200 y `{ usuario, token }` con un JWT verificable.

**Login inválido**
- Cuando la contraseña no coincide o el usuario no existe
- Entonces 401 `NO_AUTENTICADO` (mismo mensaje para ambos casos; no revelar cuál).

**Perfil propio**
- Dado un token válido
- Cuando `GET /auth/me`
- Entonces 200 con el usuario autenticado; sin token → 401.

---

## Recuperación de contraseña (RF-02, complemento)

> Añadido tras la auditoría de seguridad (ver `docs/INFORME_AUDITORIA_SEGURIDAD.md`).
> Extiende RF-02: un usuario que olvidó su clave puede recuperar el acceso sin
> intervención del administrador.

### Entidad
PASSWORD_RESET (tabla técnica, migración `002_password_reset.sql`; ver data-model).

### Endpoints
| Método | Ruta | Cuerpo | Respuesta |
|-------|------|--------|-----------|
| POST | `/auth/forgot-password` | `{ correo }` | 200 `{ mensaje }` (+ `token_dev` fuera de producción) |
| POST | `/auth/reset-password` | `{ token, contrasena }` | 200 `{ mensaje }` |

### Reglas
- **No revelar existencia de cuentas:** `forgot-password` responde siempre 200 con el
  mismo mensaje, exista o no el correo (o esté la cuenta `Inactiva`).
- Solo se emite token para usuarios `Activo`.
- El token es aleatorio (32 bytes, 64 hex). **Solo se guarda su hash SHA-256**, nunca
  en claro.
- Caducidad: **30 minutos** desde su emisión.
- **Un solo uso:** al restablecer, el token se marca `usado` y se invalidan además
  todos los demás tokens pendientes del mismo usuario. Todo en una transacción.
- La nueva contraseña cumple la misma política que el registro (8–72 caracteres,
  al menos una letra y un número) y se guarda como hash bcrypt.
- Token inexistente, usado o vencido → 422 `TOKEN_INVALIDO` (mismo código para los
  tres casos).
- En producción el token se entrega por correo (canal fuera de v0.1) y **nunca** en la
  respuesta HTTP. Fuera de producción se devuelve como `token_dev` para poder probar
  sin servicio de correo.
- Ambos endpoints usan el límite estricto de autenticación (10 peticiones / 15 min por
  IP → 429 `DEMASIADAS_PETICIONES`).
- Se registran eventos de seguridad (`reset_solicitado`, `reset_invalido`,
  `reset_completado`) sin incluir el token ni la contraseña.

### Escenarios de aceptación

**Flujo completo (feliz)**
- Dado un usuario Activo
- Cuando `POST /auth/forgot-password` y luego `POST /auth/reset-password` con el token
- Entonces 200 en ambos, y `POST /auth/login` funciona con la nueva contraseña.

**Token de un solo uso**
- Dado un token ya utilizado
- Cuando se vuelve a enviar a `POST /auth/reset-password`
- Entonces 422 `TOKEN_INVALIDO`.

**No revela si el correo existe**
- Cuando `POST /auth/forgot-password` con un correo no registrado
- Entonces 200 con el mismo mensaje que para uno registrado y sin `token_dev`.

**Token inválido**
- Cuando `POST /auth/reset-password` con un token que no existe
- Entonces 422 `TOKEN_INVALIDO`.
