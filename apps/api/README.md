# PETCARE 360° — API (backend)

Backend REST de **PETCARE 360°**, la solución que conecta prestadores de servicios
para mascotas (veterinarios, empresas) con propietarios, para servicios integrales a
domicilio. Este repositorio implementa el punto de *software* de la entrega final del
proyecto, construido con **spec-driven development**: las especificaciones viven en
[`specs/`](./specs) y el código las implementa y las valida con pruebas.

> Proyecto académico — Gerencia de Proyectos Informáticos, Politécnico Grancolombiano.
> Subgrupo 7. Primer incremento (v0.1): backend + base de datos.

## Stack

Node.js 20+ · Express 4 · PostgreSQL 16 (`pg`, SQL parametrizado) · JWT · bcrypt ·
zod (validación) · Vitest + Supertest (pruebas).

## Spec-driven development

```
specs/
├── constitution.md     # principios inviolables (stack, arquitectura, seguridad)
├── 00-overview.md       # visión, alcance y trazabilidad RF → módulo → entidad
├── data-model.md        # modelo de datos (fiel al diccionario de la Entrega 2)
├── api-contract.md      # contrato REST (endpoints, errores, transiciones)
├── features/            # un spec por funcionalidad, con criterios de aceptación
├── plan.md              # plan técnico de implementación
└── tasks.md             # desglose de tareas
```

Flujo: **spec → plan → tasks → implement**. Cada endpoint tiene un spec que lo
describe y una prueba que valida su criterio (CP-01…CP-08).

## Puesta en marcha

### 1. Requisitos
Node.js 20+ y PostgreSQL 16 (local o vía Docker).

### 2. Instalar dependencias
```bash
npm install
```

### 3. Variables de entorno
```bash
cp .env.example .env     # ajusta DATABASE_URL y JWT_SECRET
```

### 4. Base de datos
Con Docker:
```bash
docker compose up -d       # levanta PostgreSQL 16 en localhost:5432
```
Migración + datos de ejemplo:
```bash
npm run db:reset           # recrea el esquema y carga el seed
```

### 5. Ejecutar
```bash
npm run dev                # desarrollo (recarga en caliente)
npm start                  # producción
# API en http://localhost:3000/api/v1  ·  salud: GET /api/v1/health
```

### 6. Pruebas
```bash
npm test                   # Vitest + Supertest (48 pruebas: aceptación CP-01…CP-08, seguridad, rol Personal y soporte a la app web)
```

## Credenciales de ejemplo (seed)

| Rol | Correo | Contraseña |
|-----|--------|-----------|
| Administrador | `admin@petcare360.co` | `Admin123*` |
| Cliente | `cliente@demo.co` | `Cliente123*` |
| Personal (veterinario) | `carlos.vet@vetsur.co` | `Personal123*` |
| Personal (estilista) | `diana.estetica@vetsur.co` | `Personal123*` |

## Endpoints principales (`/api/v1`)

| Método | Ruta | Rol | RF |
|-------|------|-----|----|
| POST | `/auth/register` | — | RF-01 |
| POST | `/auth/login` | — | RF-02 |
| GET | `/auth/me` | autenticado | RF-02 |
| POST | `/auth/forgot-password` | — | RF-02 |
| POST | `/auth/reset-password` | — | RF-02 |
| CRUD | `/mascotas` | Cliente | RF-03 |
| GET | `/planes`, `/servicios` | autenticado | RF-04 |
| POST/PATCH | `/planes`, `/servicios` | Administrador | RF-10 |
| POST/GET | `/suscripciones` | Cliente | RF-05, RF-11 |
| POST/GET | `/citas` | según rol | RF-06, RF-07 |
| GET | `/citas/disponibilidad` | Cliente/Admin | RF-06 |
| PATCH | `/citas/:id/estado` | Cliente/Personal/Admin | RF-07 |
| POST | `/citas/:id/tratamiento` | Personal asignado/Admin | RF-08 |
| POST | `/citas/:id/calificacion` | Cliente | RF-12 |
| GET/POST/PATCH | `/personal` | Administrador | RF-05 (maestro) |
| PATCH | `/auth/me` | autenticado | RF-02 |

Contrato completo en [`specs/api-contract.md`](./specs/api-contract.md).

## Ejemplo rápido (curl)

```bash
# Login
TOKEN=$(curl -s -X POST localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"correo":"cliente@demo.co","contrasena":"Cliente123*"}' | jq -r .token)

# Listar planes
curl -s localhost:3000/api/v1/planes -H "Authorization: Bearer $TOKEN" | jq
```

## Estructura del código

```
src/
├── config/        env + pool de PostgreSQL (query, withTransaction)
├── middleware/    auth (JWT, rol), validate (zod), error (uniforme),
│                  rateLimit, httpsOnly, accessLog
├── utils/         AppError, jwt, password (bcrypt), logger (eventos de seguridad)
├── modules/       auth · mascotas · catalogo · suscripciones · citas
│                  (cada uno: routes → controller → service → schema)
├── app.js         ensambla Express
└── server.js      arranca el servidor
db/
├── migrations/001_init.sql            esquema (13 entidades, fiel al diccionario)
├── migrations/002_password_reset.sql  tokens de recuperación (tabla técnica)
├── migrations/003_personal_usuario.sql rol Personal y enlace PERSONAL → USUARIO
├── security/01_app_role.sql           rol petcare_app de mínimo privilegio
└── seed.sql                           datos de ejemplo
docs/
└── INFORME_AUDITORIA_SEGURIDAD.md     auditoría (13 hallazgos) y riesgos residuales
```

## Seguridad y Ley 1581 de 2012

- Contraseñas solo como hash bcrypt; ningún endpoint devuelve `contrasena_hash`.
- El registro exige consentimiento de datos (`autoriza_datos`).
- Autorización por rol y aislamiento de recursos por propietario.
- Recuperación de contraseña con tokens de un solo uso, guardados como hash SHA-256
  y con caducidad de 30 minutos; la respuesta no revela si el correo existe.
- Límite de peticiones (global y estricto en `/auth/*`), `helmet`, CORS con lista
  blanca, HTTPS obligatorio en producción y validación del `JWT_SECRET` al arrancar.
- Esquemas zod estrictos (rechazan campos desconocidos) y log de eventos de seguridad
  sin credenciales ni tokens.

Detalle en [`SECURITY.md`](./SECURITY.md) y
[`docs/INFORME_AUDITORIA_SEGURIDAD.md`](./docs/INFORME_AUDITORIA_SEGURIDAD.md).

## Alcance y siguientes incrementos

v0.1 cubre autenticación (con recuperación de contraseña), mascotas, catálogo,
suscripciones/pago y citas (programación, estados, tratamiento y calificación). El rol
**Personal** inicia sesión, ve su agenda y registra el tratamiento de sus citas
(`specs/features/06-personal.md`). Pendiente para después: gestión de personal por el
Administrador (alta de cuentas), rutas de atención optimizadas, notificaciones, pasarela de pago real,
reportes del administrador y los clientes (app móvil y portal web) que consumen esta API.
