# PETCARE 360°

Plataforma que conecta prestadores de servicios para mascotas (veterinarios, estilistas,
empresas) con propietarios, para servicios integrales a domicilio. Una sola app web
instalable (PWA) sirve a los tres roles: **Cliente**, **Personal** y **Administrador**.

## Estructura

```
apps/
├── api/    Backend REST — Node 22 · Express · PostgreSQL 16 (ver apps/api/README.md)
└── web/    Frontend — React · Vite · TypeScript (PWA instalable, tres roles)
DESIGN.md        Sistema de diseño (fuente de verdad de tokens)
DEPLOYMENT.md    Despliegue a producción: Vercel + Supabase, costo $0
docs/            Informes de diseño
.github/         CI (pruebas + build) y keep-alive de Supabase
```

Cada app es un paquete independiente con su propio `package-lock.json` (sin workspaces),
para que Vercel despliegue cada una con su *Root Directory*.

## Desarrollo local

Requisitos: Node.js 22 y PostgreSQL 16 (local o `docker compose up -d` en `apps/api`).

```bash
# API → http://localhost:3000/api/v1
cd apps/api
npm ci
cp .env.example .env
npm run db:reset     # esquema + datos de demostración (solo base local)
npm run dev

# Web → http://localhost:5173
cd apps/web
npm ci
cp .env.example .env # VITE_API_URL=http://localhost:3000/api/v1
npm run dev
```

Pruebas: `cd apps/api && npm test` (recrea el esquema; se niega a correr contra bases
remotas). Credenciales de demostración en `apps/api/README.md`.

## La app web

| Rol | Qué hace | Entra en |
|---|---|---|
| Cliente | Registra mascotas, agenda visitas a domicilio con horarios libres reales, contrata planes, cancela y califica | `/cliente` |
| Personal | Agenda por día, confirma, marca realizada / no atendida y registra el tratamiento | `/personal` |
| Administrador | Panel del día, todas las citas con filtros, catálogo (planes y servicios) y gestión de personal | `/admin` |

Móvil primero con barra inferior; en escritorio (≥ 1024 px) navegación lateral. Cada rol
tiene su color en la barra superior (Cliente navy, Personal verde, Administrador ámbar).
Spec: `apps/web/specs/00-frontend.md`. La PWA guarda en caché solo la aplicación, nunca
los datos de la API.

## Forma de trabajo

Spec-driven development: `apps/api/specs/` (constitución → spec → plan → tareas → código).
La UI usa solo tokens de `DESIGN.md` y cumple WCAG 2.2 AA.

## Producción

Ver [`DEPLOYMENT.md`](./DEPLOYMENT.md). El repositorio es público: ningún secreto se
versiona; todo va en variables de entorno de Vercel y secretos de GitHub Actions.
