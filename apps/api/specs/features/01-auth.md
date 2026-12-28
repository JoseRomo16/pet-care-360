# Feature: Autenticación y cuentas (RF-01, RF-02)

## Objetivo
Permitir que un propietario cree su cuenta con consentimiento de datos e inicie
sesión para obtener un token de acceso.

## Entidad
USUARIO (ver data-model). El rol por defecto en registro es `Cliente`.

## Endpoints
`POST /auth/register`, `POST /auth/login`, `GET /auth/me`,
`POST /auth/forgot-password`, `POST /auth/reset-password` (ver sección
*Recuperación de contraseña*), `POST /auth/activar`, `POST /auth/reenviar-activacion`,
`POST /auth/google`, `POST /auth/google/registro`.

## Reglas
- La contraseña se guarda solo como hash bcrypt; nunca se devuelve.
- `correo` y `numero_documento` únicos; duplicado → 409 `CONFLICTO`.
- `autoriza_datos` debe ser `true`; si no → 422 `CONSENTIMIENTO_REQUERIDO`.
- **Solo mayores de edad**: `declara_mayor_edad` es obligatorio y debe ser exactamente `true` (registro normal y
  `/auth/google/registro`); si falta o es `false` → 400 `VALIDATION_ERROR` con el campo `declara_mayor_edad`.
  `tipo_documento` admite solo `CC`, `CE` o `PAS` (la tarjeta de identidad, `TI`, se retiró; migración 011). La
  declaración es un campo obligatorio validado, no un evento de `consentimiento` (no se registra fecha ni versión).
- **Formato de celular y documento (QA P2‑6)** — `utils/datosContacto.js` (espejo en la web: `apps/web/src/lib/contacto.ts`; una prueba comprueba que coinciden):
  - **Celular:** móvil colombiano de 10 dígitos que empieza por 3, con o sin `+57`/`57`, admitiendo espacios, guiones y paréntesis. Se **guarda siempre como los 10 dígitos** (`3001234567`).
  - **Documento:** `CC` solo dígitos, de 6 a 10 (se aceptan puntos y espacios y se guardan sin ellos); `CE` y `PAS` alfanuméricos de 5 a 20, en mayúsculas. **Sin `TI`.**
  - Se aplica en el registro, `POST /auth/google/registro`, `PATCH /auth/me` y al crear/editar personal (`POST/PATCH /personal`; al crear admite `tipo_documento`, por defecto `CC`). Error: 400 `VALIDATION_ERROR` con el campo y su mensaje.
  - **Datos antiguos:** no se validan al iniciar sesión ni al editar otros campos; un campo solo se valida si la persona lo cambia.
- **Ciudad del perfil:** texto libre en la API (las cuentas antiguas con «bogota» o «Cali» siguen entrando y editando); si coincide con una ciudad de cobertura se guarda con el nombre oficial. La cobertura se exige al agendar y al comprar un plan, no al registrarse. La web usa un selector con las ciudades de `GET /configuracion`.
- `estado` del usuario inicia en `Activo`. Un usuario `Inactivo` no puede iniciar sesión.
- El token JWT incluye `{ sub, rol }` y expira según configuración.

## Escenarios de aceptación

**CP-01 — Registro con autorización (feliz)**
- Dado un correo no registrado y `autoriza_datos = true`
- Cuando `POST /auth/register` con datos válidos
- Entonces 201, devuelve el usuario (sin `contrasena_hash`), `requiere_activacion: true`,
  **sin** token de sesión, y envía el correo de activación.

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
- La nueva contraseña cumple la misma política que el registro (8–15 caracteres,
  al menos una letra y un número) y se guarda como hash bcrypt.
- Token inexistente, usado o vencido → 422 `TOKEN_INVALIDO` (mismo código para los
  tres casos).
- El token se entrega por correo; en producción **nunca** va en la respuesta HTTP. Fuera
  de producción se devuelve además como `token_dev` para probar sin buzón.
- Restablecer la contraseña demuestra el control del buzón: activa la cuenta si faltaba.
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

---

## Activación por correo

- El registro público con contraseña crea la cuenta con `correo_verificado = false`. Las
  cuentas anteriores, las del seed y las de Google nacen o quedan verificadas. Las
  **creadas por el administrador** (profesionales) nacen sin verificar y con
  `contrasena_pendiente = true` (hash aleatorio inservible): ver «Profesional invitado».
- Token aleatorio de 32 bytes, solo se guarda su SHA-256 (`ACTIVACION_CUENTA`), vence en
  **24 horas**, un solo uso; emitir uno nuevo anula los anteriores.
- `POST /auth/activar { token, contrasena }` → 200; inválido, usado, vencido o contraseña distinta a la del registro → 422 `TOKEN_INVALIDO`. La contraseña evita el pre-secuestro: quien registra el correo de otra persona con una clave suya no puede activar la cuenta cuando la víctima abre el enlace.
  No entrega sesión (ni token ni cookie): responde `{ mensaje, correo }` y la web inicia sesión con ese `correo` y la contraseña que la persona acaba de escribir, por el inicio de sesión de siempre (QA P3‑1); si eso falla, queda el aviso «Tu cuenta está activa» con el botón para iniciar sesión. Al activar se envía el correo de bienvenida.
- La web activa con un clic explícito (los analizadores de correo que abren enlaces no
  consumen el token).
- Login sin activar: 403 `CUENTA_NO_ACTIVADA`, **solo** con la contraseña correcta.
- `POST /auth/reenviar-activacion { correo }` → 200 uniforme. Límite: 5 / 15 min por IP y
  un correo por minuto por cuenta.
- El login y la recuperación comparan el correo sin distinguir mayúsculas.

## Profesional invitado (cuenta creada por el administrador)

- `POST /personal` con `cuenta { direccion, ciudad, autoriza_datos }` **no lleva contraseña**
  (el esquema la rechaza). Crea el usuario `Personal` con `correo_verificado=false`,
  `contrasena_pendiente=true` y envía la invitación (plantilla `activacionProfesional`: cargo y
  quién invita; enlace `/activar?token=…&modo=crear`, 24 h). Sin activar no hay login.
- `POST /auth/activar { token, contrasena }` en una cuenta pendiente: `contrasena` es la contraseña
  **nueva** que elige su dueño (política única); si no la cumple → 400 y el enlace sigue vigente.
  Las cuentas de autorregistro conservan la comprobación de la contraseña del registro
  (pre-secuestro). El correo de la ficha lo escribió el administrador, no un tercero.
- Admin: `POST /personal/:id/reenviar-activacion` (solo pendientes; activa → 422 `CUENTA_YA_ACTIVA`)
  y `POST /personal/:id/restablecer-contrasena` (solo activas; pendiente → 422 `CUENTA_PENDIENTE`).
  Respuesta `{ correo_enviado, token_dev? }`. Una cuenta pendiente no se completa con Google.
- La lista de personal expone `activacion_pendiente` junto a `tiene_cuenta`.

## Política de contraseña y sesiones

- Contraseña nueva: 8–15 caracteres, una letra y un número. Definida una sola vez en
  `src/utils/politicaContrasena.js`; la web tiene su espejo (`apps/web/src/lib/contrasena.ts`) y
  `tests/contrasena.test.js` comprueba que coinciden.
- `usuario.sesion_version` sube al cambiar o restablecer la contraseña, al anular una contraseña por
  vincular Google y al desactivar al usuario. El JWT lleva `sv`; `requireAuth` consulta
  `{rol, estado, sesion_version}` (caché en memoria de `SESION_CACHE_TTL_MS`, 30 s por defecto, que se
  invalida al instante en la instancia que hizo el cambio) y responde 401 `SESION_REVOCADA` si la
  versión no coincide o el usuario está inactivo. El rol sale de la BD, no del token. Trade-off: con
  varias instancias, un cambio hecho en otra se nota como mucho tras el TTL (`0` = sin caché, una
  consulta por PK en cada petición).
- Duplicados (B13): «Ya existe una cuenta con ese correo / documento». En el registro público ya era
  posible averiguar si existía un correo o un documento (409 variando un solo dato), así que nombrar
  el campo no amplía lo averiguable; el freno es el límite de intentos.

## Continuar con Google

- La web usa Google Identity Services; la API verifica el ID token (firma, audiencia
  `GOOGLE_CLIENT_ID`, emisor, vigencia y `email_verified`). Sin `GOOGLE_CLIENT_ID`: 503
  `GOOGLE_NO_CONFIGURADO` y la web oculta el botón.
- `POST /auth/google { credential }`: cuenta existente → `{ usuario, token }`; si no →
  `{ requiere_registro: true, perfil }`.
- `POST /auth/google/registro`: `credential` + documento, nombres, teléfono, dirección,
  ciudad y `autoriza_datos = true` → 201 con sesión; envía la bienvenida. El correo sale
  del token, nunca del cuerpo.
- Vinculación con una cuenta existente del mismo correo:
  - solo si Google administra el buzón (`@gmail.com` o Workspace); si no → 409;
  - cuenta **sin activar**: se trata como registro nuevo y sus datos y contraseña se
    reemplazan (evita el pre-registro por un tercero);
  - cuenta de Cliente que nunca demostró el buzón (anterior a la activación): se vincula y
    **se anula su contraseña** (`contrasena_anulada: true`);
  - cuenta ya comprobada, Personal o Administrador: se vincula y conserva la contraseña.
- Las cuentas creadas con Google no tienen contraseña; pueden crear una con «¿Olvidaste tu
  contraseña?».

## Correos

Plantillas (HTML + texto, variables escapadas) en `src/mail/plantillas.js`: activación,
bienvenida y restablecimiento. SMTP por variables de entorno; en desarrollo sin SMTP se
escriben en `.mail-outbox/`. En producción, sin `SMTP_HOST` y `APP_URL` el registro
responde 503 `CORREO_NO_CONFIGURADO`. Vista previa: `npm run mail:preview`.

