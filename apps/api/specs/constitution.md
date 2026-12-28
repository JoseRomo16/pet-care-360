# Constitución del proyecto — PETCARE 360° API

> Principios inviolables que gobiernan **cómo** se construye este backend.
> Toda especificación, plan, tarea e implementación debe respetarlos. Si una
> decisión de implementación contradice esta constitución, gana la constitución.

## 1. Propósito y alcance

PETCARE 360° es una solución que conecta prestadores de servicios para mascotas
(veterinarios, empresas) con propietarios, para servicios integrales a domicilio.
Este repositorio es el **backend (API REST)** que soporta la app móvil del cliente,
la agenda del personal y el portal de administración.

La trazabilidad con el trabajo académico es obligatoria: cada endpoint debe poder
mapearse a un requerimiento funcional (RF-01…RF-12), un caso de uso y una o más
entidades del modelo de datos (MER / diccionario de datos de la Entrega 2).

## 2. Stack tecnológico (fijo)

- **Lenguaje/runtime:** Node.js 20+ (ESM, `"type": "module"`).
- **Framework HTTP:** Express 4.
- **Base de datos:** PostgreSQL 16. Acceso con el driver `pg` (sin ORM) usando
  **consultas parametrizadas** siempre.
- **Autenticación:** JSON Web Tokens (JWT), stateless.
- **Hash de contraseñas:** bcrypt (coste ≥ 10), mediante `bcryptjs` (implementación
  en JavaScript puro, mismo algoritmo y formato de hash; evita compilación nativa en
  Windows y en el despliegue).
- **Validación de entrada:** zod, en el borde (middleware), antes del controlador.
- **Endurecimiento HTTP:** `helmet` (cabeceras de seguridad), `cors` (lista blanca de
  orígenes), `express-rate-limit` (límite de peticiones).
- **Configuración:** `dotenv` (variables de entorno desde `.env`).
- **Pruebas:** Vitest + Supertest.
- No se introducen dependencias fuera de esta lista sin actualizar esta constitución.

## 3. Arquitectura

Arquitectura en capas por módulo de dominio. Cada módulo vive en
`src/modules/<dominio>/` y se organiza en tres archivos:

- `*.routes.js` — define rutas y conecta middleware (auth, validación).
- `*.controller.js` — traduce HTTP ↔ dominio; **sin** SQL ni reglas de negocio.
- `*.service.js` — reglas de negocio y acceso a datos (SQL parametrizado).

Regla de dependencia: `routes → controller → service → db`. Nunca al revés.
Un controlador no importa otro controlador; la lógica compartida va a `utils/`.

## 4. Contrato de la API

- Prefijo de versión: todas las rutas bajo `/api/v1`.
- JSON en requests y responses (`Content-Type: application/json`).
- Nombres de recursos en plural y en español del dominio: `/mascotas`, `/citas`,
  `/planes`, `/suscripciones`, `/servicios`, `/auth`.
- Respuesta de éxito: el recurso o la colección directamente, o `{ "data": ... }`
  para colecciones paginadas con `{ "data": [...], "meta": { "page", "limit", "total" } }`.
- Respuesta de error (uniforme):
  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [ … ] } }
  ```
- Códigos: 200 OK, 201 Created, 204 No Content, 400 validación, 401 no autenticado,
  403 sin permiso, 404 no encontrado, 409 conflicto, 422 regla de negocio,
  429 demasiadas peticiones, 500 interno.

## 5. Seguridad y cumplimiento (Ley 1581 de 2012)

- La contraseña **nunca** se almacena ni se devuelve en texto plano; solo el hash.
- Ningún endpoint devuelve `contrasena_hash`.
- El registro exige `autoriza_datos = true` (consentimiento informado); sin él se
  rechaza con 422.
- Autorización por rol: `Cliente`, `Personal`, `Administrador`. Un Cliente solo
  accede a sus propios recursos (sus mascotas, sus citas, sus suscripciones).
- Datos sensibles mínimos; no se registran logs con credenciales ni tokens. Los logs guardan la ruta **sin query string** (`rutaParaLog`): lo que alguien busca o filtra (nombres, correos) no se registra.
- Los secretos de un solo uso (p. ej. tokens de recuperación de contraseña) se
  guardan solo como hash, caducan y se consumen en una transacción.
- Los endpoints de autenticación tienen límite estricto de peticiones por IP.
- En producción: HTTPS obligatorio, `JWT_SECRET` fuerte (≥ 32 caracteres) y CORS
  con lista blanca (nunca `*`); la app se niega a arrancar si no se cumple.

## 6. Datos

- El esquema SQL es la fuente de verdad en ejecución y debe ser **fiel al
  diccionario de datos** de la Entrega 2 (nombres de tabla/campo, tipos, llaves,
  nulabilidad). Cambios al modelo → migración nueva, nunca edición destructiva.
- Toda escritura que toca varias tablas (p. ej. contratar plan = suscripción + pago)
  se hace dentro de una **transacción**.
- Timestamps de auditoría (`fecha_registro`, `fecha_creacion`) los pone el servidor.

## 7. Calidad

- Todo endpoint del primer incremento tiene al menos una prueba automatizada que
  valida su criterio de aceptación (CP-01…CP-08).
- No se hace *merge* de código con pruebas en rojo.
- Errores de negocio se lanzan como `AppError(code, status, message)`; el middleware
  de error los formatea. Nunca se filtra un stack trace al cliente en producción.

## 8. Flujo spec-driven

El orden de trabajo es **spec → plan → tasks → implement**:

1. `specs/features/*.md` definen el *qué* (comportamiento y criterios).
2. `specs/plan.md` define el *cómo* técnico.
3. `specs/tasks.md` desglosa en tareas verificables.
4. El código implementa las tareas y se valida contra los criterios del spec.

Ningún endpoint se implementa sin un spec que lo describa.

## 9. Enmiendas

Registro de cambios a esta constitución (las enmiendas no se borran).

| # | Fecha | Cambio | Motivo |
|---|-------|--------|--------|
| E-1 | 2026-12-10 | §2: se formalizan `bcryptjs`, `helmet`, `cors`, `express-rate-limit` y `dotenv`. | Ya estaban en uso tras la auditoría de seguridad sin haberse registrado aquí. |
| E-2 | 2026-12-10 | §4: se añade 429. §5: reglas de secretos de un solo uso, límite de peticiones y requisitos de producción. | Alinear la constitución con el endurecimiento implementado. |
| E-3 | 2026-12-10 | Se documenta en `features/01-auth.md` y `api-contract.md` la recuperación de contraseña. | Los endpoints existían sin spec (incumplía §8). |
