# Plan técnico de implementación — v0.1

> Plan del primer incremento, conservado como referencia histórica. La estructura real hoy (módulos, middleware, correo,
> scripts) está en [`apps/api/README.md`](../README.md) y el esquema en [`data-model.md`](./data-model.md).

Deriva de la constitución, el modelo de datos y las features. Describe el *cómo*.

## Estructura de carpetas

```
petcare360-api/
├── specs/                      # SDD: constitution, specs, plan, tasks
├── db/
│   ├── migrations/001_init.sql # esquema fiel al diccionario
│   └── seed.sql                # datos de ejemplo
├── src/
│   ├── config/
│   │   ├── env.js              # carga y valida variables de entorno
│   │   └── db.js               # pool de pg + helpers query/tx
│   ├── middleware/
│   │   ├── auth.js             # verifica JWT, exige rol
│   │   ├── validate.js         # valida body/params con zod
│   │   └── error.js            # AppError + manejador global
│   ├── utils/
│   │   ├── AppError.js
│   │   ├── jwt.js              # firma/verifica tokens
│   │   └── password.js         # bcrypt hash/compare
│   ├── modules/
│   │   ├── auth/      (routes, controller, service, schema)
│   │   ├── mascotas/
│   │   ├── catalogo/
│   │   ├── suscripciones/
│   │   └── citas/
│   ├── app.js                  # arma Express (helmet, json, rutas, errores)
│   └── server.js               # arranca el servidor
├── tests/                      # Vitest + Supertest por feature
├── docker-compose.yml          # PostgreSQL 16 para desarrollo
├── .env.example
└── package.json
```

## Decisiones técnicas

- **ESM** (`"type": "module"`): imports `import … from`.
- **pg Pool** único compartido (`src/config/db.js`) con helpers:
  `query(text, params)` y `withTransaction(fn)` que entrega un client y hace
  COMMIT/ROLLBACK automático.
- **Migración por SQL plano** ejecutada con un script npm (`db:migrate`) que corre
  los archivos de `db/migrations` en orden. Simple y transparente para la defensa
  académica; sin herramienta de migraciones externa.
- **Validación con zod** en `validate(schema, 'body'|'params'|'query')`; el esquema
  vive junto al módulo (`*.schema.js`).
- **Auth:** `requireAuth` (verifica token, carga `req.user = { id, rol }`) y
  `requireRole('Administrador')`. La pertenencia de recursos (dueño) se verifica en
  el service con el `id_usuario` del token.
- **Errores:** los services lanzan `AppError(code, status, message, details)`; el
  middleware `error.js` responde con el formato uniforme. Zod → 400.
- **Seguridad:** `helmet`, límite de tamaño de body, CORS configurable. Nunca se
  seleccionan columnas de contraseña en las respuestas (vista/whitelist de columnas).

## Variables de entorno (`.env`)

```
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://petcare:petcare@localhost:5432/petcare360
JWT_SECRET=cambia-esto
JWT_EXPIRES=1d
BCRYPT_ROUNDS=10
CORS_ORIGIN=*
```

## Estrategia de pruebas

- Base de datos de prueba efímera (la misma instancia, esquema recreado antes de la
  suite). `tests/helpers/db.js` ejecuta migración + seed mínimo.
- Supertest contra la app Express (sin levantar puerto).
- Una suite por feature cubriendo los CP-01…CP-08 y los caminos de error clave.

## Orden de construcción

Scaffold → migración/seed → utils → middleware → auth → mascotas → catálogo →
suscripciones → citas → pruebas → verificación end-to-end.
