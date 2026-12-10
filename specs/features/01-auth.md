# Feature: Autenticación y cuentas (RF-01, RF-02)

## Objetivo
Permitir que un propietario cree su cuenta con consentimiento de datos e inicie
sesión para obtener un token de acceso.

## Entidad
USUARIO (ver data-model). El rol por defecto en registro es `Cliente`.

## Endpoints
`POST /auth/register`, `POST /auth/login`, `GET /auth/me`.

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
