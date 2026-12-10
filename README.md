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
npm test                   # Vitest + Supertest (24 pruebas)
```

## Credenciales de ejemplo (seed)

| Rol | Correo | Contraseña |
|-----|--------|-----------|
| Administrador | `admin@petcare360.co` | `Admin123*` |
| Cliente | `cliente@demo.co` | `Cliente123*` |

## Endpoints principales (`/api/v1`)

| Método | Ruta | Rol | RF |
|-------|------|-----|----|
| POST | `/auth/register` | — | RF-01 |
| POST | `/auth/login` | — | RF-02 |
| GET | `/auth/me` | autenticado | RF-02 |
| CRUD | `/mascotas` | Cliente | RF-03 |
| GET | `/planes`, `/servicios` | autenticado | RF-04 |
| POST/PATCH | `/planes`, `/servicios` | Administrador | RF-10 |
| POST/GET | `/suscripciones` | Cliente | RF-05, RF-11 |
| POST/GET | `/citas` | según rol | RF-06, RF-07 |
| PATCH | `/citas/:id/estado` | Cliente/Admin | RF-07 |
| POST | `/citas/:id/tratamiento` | Administrador | RF-08 |
| POST | `/citas/:id/calificacion` | Cliente | RF-12 |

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
├── middleware/    auth (JWT, rol), validate (zod), error (uniforme)
├── utils/         AppError, jwt, password (bcrypt)
├── modules/       auth · mascotas · catalogo · suscripciones · citas
│                  (cada uno: routes → controller → service → schema)
├── app.js         ensambla Express
└── server.js      arranca el servidor
db/
├── migrations/001_init.sql   esquema (13 entidades, fiel al diccionario)
└── seed.sql                   datos de ejemplo
```

## Seguridad y Ley 1581 de 2012

Contraseñas solo como hash bcrypt; el registro exige consentimiento de datos
(`autoriza_datos`); autorización por rol y aislamiento de recursos por propietario;
`helmet` y CORS configurable.

## Alcance y siguientes incrementos

v0.1 cubre autenticación, mascotas, catálogo, suscripciones/pago y citas
(programación, estados, tratamiento y calificación). Pendiente para después: login de
Personal, rutas de atención optimizadas, notificaciones, pasarela de pago real,
reportes del administrador y los clientes (app móvil y portal web) que consumen esta API.
