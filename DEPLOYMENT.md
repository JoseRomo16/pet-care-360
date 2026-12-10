# Despliegue a producción — PETCARE 360° (costo $0)

## Topología

```
Navegador (PWA) ──HTTPS──▶ Vercel · proyecto "petcare-web"  (apps/web, estático)
      │
      └──HTTPS (CORS lista blanca)──▶ Vercel · proyecto "petcare-api" (apps/api, función serverless)
                                            │  /api/(.*) → api/index.js (app Express exportada)
                                            │  rol petcare_app · SSL verificado con la CA de Supabase
                                            ▼
                              Supabase (solo PostgreSQL 16)
                              · pooler de transacciones :6543 → API
                              · pooler de sesión :5432 → migraciones (IPv4)
                              · RLS deny-all en todas las tablas (la API REST de Supabase no ve datos)
GitHub Actions: CI (pruebas + build) · keep-alive (SELECT 1 cada 3 días, rol petcare_keepalive)
```

Región recomendada: Supabase **South America (São Paulo, sa-east-1)** y funciones de Vercel
en **gru1** (ya fijado en `apps/api/vercel.json`). Si eliges otra región en Supabase,
cambia `regions` para que coincidan.

> Sobre `serverless-http`: no se usa. Ese adaptador traduce eventos de AWS Lambda; Vercel
> invoca la función como `(req, res)` de Node, que es la firma de Express, así que
> `api/index.js` exporta la app directamente (patrón documentado por Vercel).

## 1. Supabase (base de datos)

1. Crea un proyecto (plan Free) en la región elegida. Guarda la contraseña de `postgres`.
2. **Database → Settings → SSL Configuration → Download certificate**: guarda el `.crt`
   fuera del repositorio (está en `.gitignore`, pero no lo pongas dentro).
3. **Connect**: copia el *Session pooler* (puerto 5432) y el *Transaction pooler* (6543).
   El usuario del pooler tiene el formato `<rol>.<project_ref>`.
4. Migraciones, desde tu equipo (como `postgres`, por el pooler de sesión):
   ```bash
   cd apps/api && npm ci
   DATABASE_SSL=require DATABASE_CA_CERT_FILE=/ruta/prod-ca.crt \
   DATABASE_URL='postgresql://postgres.<ref>:<clave_postgres>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
   npm run db:migrate
   ```
   `db:reset`, `db:seed` y `npm test` **se niegan** a correr contra hosts no locales.
5. **SQL Editor**: pega y ejecuta `apps/api/db/security/02_supabase_app_role.sql`
   (crea `petcare_app` con BYPASSRLS y `petcare_keepalive` sin privilegios). Luego, por
   separado (las claves nunca van al repo):
   ```sql
   ALTER ROLE petcare_app       WITH PASSWORD '<openssl rand -hex 32>';
   ALTER ROLE petcare_keepalive WITH PASSWORD '<openssl rand -hex 32>';
   ```
   Si `CREATE ROLE ... BYPASSRLS` fuese rechazado, crea en su lugar políticas
   `CREATE POLICY app_all ON <tabla> TO petcare_app USING (true) WITH CHECK (true);`.
6. Primer administrador (el seed de demo no se usa en producción):
   ```bash
   DATABASE_SSL=require DATABASE_CA_CERT_FILE=/ruta/prod-ca.crt DATABASE_URL='<session pooler como postgres>' \
   ADMIN_CORREO=... ADMIN_CONTRASENA=... ADMIN_NUMERO_DOCUMENTO=... ADMIN_NOMBRES=... \
   ADMIN_APELLIDOS=... ADMIN_TELEFONO=... ADMIN_DIRECCION=... ADMIN_CIUDAD=... npm run admin:create
   ```
7. Tras cada migración nueva: `npm run db:migrate` y re-ejecuta el paso 5 (idempotente).

## 2. Vercel — API (`petcare-api`)

New Project → importa `pet-care-360` → **Root Directory `apps/api`**, Framework *Other*.

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgresql://petcare_app.<ref>:<clave>@aws-0-<region>.pooler.supabase.com:6543/postgres` (sin `sslmode`) |
| `DATABASE_CA_CERT` | contenido PEM del certificado (multilínea, o con `\n` escapados) |
| `JWT_SECRET` | `openssl rand -hex 32` (≥ 32 caracteres; la app no arranca si es débil) |
| `JWT_EXPIRES` | `1d` |
| `BCRYPT_ROUNDS` | `10` |
| `CORS_ORIGIN` | `https://<petcare-web>.vercel.app` (lista separada por comas; nunca `*`) |
| `TRUST_PROXY` | `1` |
| `DB_POOL_MAX` | `3` (opcional) |

Comprobación: `https://<petcare-api>.vercel.app/api/v1/health` → `{"status":"ok"}`.

## 3. Vercel — Frontend (`petcare-web`)

New Project → mismo repo → **Root Directory `apps/web`**, Framework *Vite*.

| Variable | Valor |
|---|---|
| `VITE_API_URL` | `https://<petcare-api>.vercel.app/api/v1` (pública: nunca secretos) |

El build falla si falta. Tras desplegar, copia el dominio final a `CORS_ORIGIN` de la API
y vuelve a desplegar la API. Si usas previews, añade también su dominio.

## 4. GitHub Actions

Settings → Secrets and variables → Actions:

| Secreto | Valor |
|---|---|
| `SUPABASE_KEEPALIVE_URL` | `postgresql://petcare_keepalive.<ref>:<clave>@aws-0-<region>.pooler.supabase.com:5432/postgres` |
| `SUPABASE_CA_CERT` | contenido PEM del certificado |

Ejecuta *Supabase keep-alive* a mano una vez (Actions → Run workflow) para validarlo.
GitHub pausa los cron tras 60 días sin commits: reactívalo si ocurre.

## Límites conocidos del plan gratuito

- Rate limiting en memoria: en serverless cada instancia cuenta por separado (protección
  parcial). Mejora futura: almacén compartido.
- Supabase Free: 500 MB, sin backups descargables (haz `pg_dump` periódico por el pooler de sesión).
- Vercel Hobby es para uso no comercial; si el proyecto se comercializa, requiere plan Pro.
- No hay envío de correos aún: `forgot-password` no entrega el enlace en producción.
