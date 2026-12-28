# PETCARE 360° — API (backend)

Backend REST de **PETCARE 360°**, la solución que conecta prestadores de servicios
para mascotas (veterinarios, empresas) con propietarios, para servicios integrales a
domicilio. Este repositorio implementa el punto de *software* de la entrega final del
proyecto, construido con **spec-driven development**: las especificaciones viven en
[`specs/`](./specs) y el código las implementa y las valida con pruebas.

> Proyecto académico — Gerencia de Proyectos Informáticos, Politécnico Grancolombiano.
> Subgrupo 7. Hoy es la API de producción de la web (`apps/web`): corre en Render sobre PostgreSQL de
> Supabase y se publica sola al integrar en `main` (ver [`DEPLOYMENT.md`](../../DEPLOYMENT.md)).
> Estado de cada PR y de producción: [`PROGRESO.md`](../../PROGRESO.md).

## Stack

Node.js 22 · Express 4 · PostgreSQL 16 (`pg`, SQL parametrizado) · JWT · bcryptjs ·
zod (validación) · nodemailer (Brevo en producción, Mailpit en local) · Wompi (pagos) ·
Vitest + Supertest (pruebas).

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
Node.js 22 y PostgreSQL 16 (local o vía Docker). El buzón de correo de pruebas (Mailpit) también está en `docker-compose.yml`.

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
npm test                   # Vitest + Supertest: aceptación por funcionalidad (CP-01…CP-08 y las siguientes), seguridad, pagos, finanzas, «Necesito ayuda»…
                           # Recrea el esquema `public` de la base de DATABASE_URL: úsalo solo contra una base de pruebas (se niega a correr contra bases remotas).
npx vitest list            # cuántas hay hoy (el número cambia con cada PR; no se repite en los documentos)
```

## Credenciales de ejemplo (seed)

Solo desarrollo y pruebas: las crea `npm run db:seed` en una base local y **no existen en producción**.

| Rol | Correo | Contraseña |
|-----|--------|-----------|
| Administrador | `admin@petcare360.co` | `Admin123*` |
| Cliente | `cliente@demo.co` | `Cliente123*` |
| Personal (veterinario) | `carlos.vet@vetsur.co` | `Personal123*` |
| Personal (estilista) | `diana.estetica@vetsur.co` | `Personal123*` |

## Endpoints (`/api/v1`)

La lista completa de rutas, con permisos, errores y transiciones, es **una sola**:
[`specs/api-contract.md`](./specs/api-contract.md) (no se repite aquí para que no se desactualice). Resumen por módulo:

| Módulo (`src/modules/`) | Qué hace | Quién |
|---|---|---|
| `auth` | Registro, activación por correo, inicio de sesión (y con Google), recuperar contraseña, `me` | Público / sesión |
| `perfil`, `consentimientos` | Perfil, foto, preferencias, cambiar contraseña, copia de los datos propios; aceptar y retirar consentimientos | Sesión |
| `mascotas` | Mascotas, historial de salud y vacunas pendientes | Cliente (dueño); historial también Personal y Administrador |
| `catalogo`, `configuracion` | Servicios, planes (por periodo y anuales), catálogo público; ciudades, anticipación y traslado | Público / sesión / Administrador (escritura) |
| `suscripciones`, `pagos` | Planes contratados del cliente; compra de un plan o de una atención con Wompi, webhook firmado, historial de pagos | Cliente; el webhook es público con firma |
| `citas` | Disponibilidad, agendar, reprogramar, estados, «en camino», «no puedo atenderla», tratamiento, calificación, reasignación | Según rol |
| `devoluciones` | Cola de devoluciones, reintento y marcado manual | Administrador |
| `personal` | Equipo de profesionales, activación de cuentas, calificaciones, porcentaje de pago | Administrador |
| `finanzas` | Ingresos, movimientos (y CSV), planes vendidos, producción y pagos a profesionales | Administrador |
| `ayuda` | «Necesito ayuda»: solicitudes, conversación y bandeja | Cliente y Personal (las suyas); Administrador (todas) |
| `notificaciones` | Recordatorios y avisos por correo; `POST /internal/recordatorios` para el planificador | `CRON_SECRET` |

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
├── utils/         AppError, jwt, password (bcrypt), politicaContrasena, agenda, festivos,
│                  planesAnuales, sesiones, migraciones, logger (eventos de seguridad)…
├── mail/          transporte (SMTP), plantillas, plantillas-notificaciones, soporte
├── modules/       auth · perfil · consentimientos · mascotas · catalogo · configuracion ·
│                  suscripciones · pagos · citas · devoluciones · personal · finanzas ·
│                  ayuda · notificaciones
│                  (cada uno: routes → controller → service → schema)
├── app.js         ensambla Express
└── server.js      arranca el servidor
db/
├── migrations/001 … 021               esquema (001 trae las 13 entidades; el resto, una por cambio; mapa en specs/data-model.md)
├── security/01_app_role.sql           rol petcare_app de mínimo privilegio (local)
├── security/02_supabase_app_role.sql  lo mismo en Supabase: se vuelve a ejecutar tras cada migración
└── seed.sql                           datos de ejemplo (solo desarrollo)
scripts/                               migrate · seed · create-admin · recordatorios · ayuda-mantenimiento ·
                                       finanzas-rellenar · mail-preview
docs/
└── INFORME_AUDITORIA_SEGURIDAD.md     auditoría (13 hallazgos) y riesgos residuales
```

## Seguridad y Ley 1581 de 2012

- Contraseñas solo como hash bcrypt; ningún endpoint devuelve `contrasena_hash`. Las nuevas llevan de 8 a 15
  caracteres, una letra y un número (`src/utils/politicaContrasena.js`, única definición del servidor).
- El registro exige consentimiento de datos (`autoriza_datos`); los consentimientos quedan versionados y auditables.
- Sesiones revocables: cambiar o restablecer la contraseña, o desactivar la cuenta, invalida los tokens anteriores.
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

Lo que la API hace hoy está descrito, función por función, en [`specs/features/`](./specs/features) y en el
contrato; el estado de cada PR, en [`PROGRESO.md`](../../PROGRESO.md). Ya existen: autenticación con activación por
correo y Google, mascotas e historial de salud, catálogo y planes (también anuales), pagos con Wompi y devoluciones,
citas con política de inasistencia, equipo de profesionales con cuentas de acceso, notificaciones por correo,
Finanzas del administrador y «Necesito ayuda». Fuera de alcance por ahora: notificaciones push, rutas de atención
optimizadas y app móvil nativa. Gastos del negocio en Finanzas: segunda etapa.
