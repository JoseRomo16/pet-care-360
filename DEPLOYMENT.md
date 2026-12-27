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
| `CRON_SECRET` | `openssl rand -hex 32` (≥ 32 caracteres). Habilita `POST /api/v1/internal/recordatorios`; sin él, el endpoint no existe (404) |
| `APP_URL`, `SMTP_*`, `MAIL_FROM` | necesarias para que los avisos salgan (ver `.env.example`) |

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
| `API_URL` | `https://<petcare-api>.vercel.app/api/v1` (sin barra final): lo usa el workflow *Recordatorios* |
| `CRON_SECRET` | el mismo valor que `CRON_SECRET` en la API |

Ejecuta *Supabase keep-alive* a mano una vez (Actions → Run workflow) para validarlo.
GitHub desactiva los workflows programados tras 60 días sin actividad en el repositorio: reactívalos en la pestaña Actions si ocurre.

**Recordatorios** (`.github/workflows/recordatorios.yml`, cada 30 min + manual): llama a la API para enviar recordatorios de citas (24 h y 2 h antes), controles y vacunas (7 días, 1 día y el mismo día). Es gratis, pero **el cron de GitHub no es exacto**: puede retrasarse minutos (hasta ~1 h en picos) o saltarse un disparo; las ventanas de la API lo toleran y el proceso es idempotente (tabla `notificacion_enviada`), así que repetir o retrasar no duplica correos. Los avisos de salud solo salen entre 7 a. m. y 8 p. m. (Bogotá). El cron solo corre de 07:00 a 20:59 hora de Bogotá (`*/30 0,1,12-23 * * *` en UTC) para no gastar horas gratuitas de Render de noche; como la agenda atiende de 08:00 a 18:00, ningún recordatorio de cita queda fuera de esa franja (ver el análisis en el comentario del workflow). Prueba manual: Actions → *Recordatorios* → Run workflow. Local: `npm run recordatorios` en `apps/api`.

### 4.1 Catálogo público y precios de la portada

La portada (`/`) muestra precios reales pidiendo `GET /api/v1/catalogo/publico` (sin sesión, solo servicios y
planes `Activo`, `Cache-Control: public, max-age=300`, sujeta al rate limit global). Pinta primero una copia
estática y la reemplaza cuando llega la respuesta; si la API tarda más de 5 s avisa que está arrancando, y si
falla usa el último catálogo guardado en el navegador (indicando la fecha).

**El catálogo de producción debe coincidir con esta tabla oficial.** Se ajusta desde el panel de administrador
(*Catálogo*), no por SQL. Si se cambia un precio, actualiza también la copia estática de
`apps/web/src/landing/catalogo.ts`.

| Servicio | Duración | Precio (COP) | Atiende |
|---|---|---|---|
| Consulta general | 40 min | $ 60.000 | Médico veterinario |
| Vacunación | 20 min | $ 45.000 | Médico veterinario |
| Baño y peluquería | 60 min | $ 50.000 | Estilista |
| Desparasitación | 20 min | $ 35.000 | Médico veterinario |

| Plan | Precio (COP) | Vigencia | Incluye |
|---|---|---|---|
| Plan Básico | $ 90.000 | 30 días | 1 consulta general, 1 baño y peluquería |
| Plan Integral | $ 240.000 | 90 días | 3 consultas generales, 2 vacunaciones, 3 baños y peluquería, 1 desparasitación |

Los registros de prueba (p. ej. «Plan Básico QA») deben desactivarse o borrarse antes del lanzamiento: lo que esté
activo se publica en la portada.

## 5. Pagos con Wompi (Colombia)

**Costos (sin cifras verificadas):** crear la cuenta y usar el *sandbox* no cuesta. En producción Wompi
cobra una comisión **por transacción aprobada** (no vi una mensualidad en su documentación, pero las tarifas y
condiciones las fija Wompi: consúltalas en su sitio/comercial antes de cobrar de verdad). La integración usa
únicamente `fetch` nativo: sin dependencias de pago.

El proveedor se elige con `PAGOS_PROVEEDOR`. **En producción debe ser `wompi`** (con `simulada` la API no arranca).

### 5.1 Qué hacer en el Dashboard de Wompi (sandbox)
1. Crea la cuenta en https://comercios.wompi.co y entra en modo **Sandbox/Pruebas**.
2. *Desarrolladores → Llaves*: copia la llave pública `pub_test_…` y la privada `prv_test_…`.
3. *Desarrolladores → Secretos para integración técnica*: copia el **secreto de eventos** (`test_events_…`) y el
   **secreto de integridad** (`test_integrity_…`).
4. *Desarrolladores → Seguimiento de transacciones → URL de eventos* (una para sandbox y otra para producción):
   `https://<tu-api>/api/v1/pagos/webhook/wompi`.
5. En Vercel (proyecto `petcare-api`) define: `PAGOS_PROVEEDOR=wompi`, `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`,
   `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET`, y `APP_URL` (URL de la web: Wompi redirige a
   `<APP_URL>/cliente/pagos/<referencia>`). Aplica la migración `008` (`npm run db:migrate`).

### 5.2 Qué probar en sandbox (datos de prueba de Wompi)
- Tarjeta `4242 4242 4242 4242` → aprobada; `4111 1111 1111 1111` → rechazada (cualquier fecha futura y CVC de 3 dígitos).
- Nequi `3991111111` aprobado, `3992222222` rechazado. PSE: «Banco que aprueba» / «Banco que rechaza».
- Verifica: (a) aprobado → plan «Activa» y recibo en *Planes → Historial*; (b) rechazado → plan no se activa;
  (c) cerrar la pestaña tras pagar y volver: el estado se actualiza por webhook; (d) PSE pendiente muestra
  «Estamos confirmando tu pago»; (e) repetir el webhook desde el panel de Wompi no duplica nada.

### 5.2 bis Atenciones individuales y devoluciones (migraciones 012 y 013)
- Aplica `npm run db:migrate` (012: pago por cita y estado «Pendiente de pago»; 013: tabla `devolucion`). Son aditivas e idempotentes.
- El horario de una atención por pagar se retiene `PAGOS_EXPIRA_MIN` minutos; se libera al consultar disponibilidad y en el cron
  (`POST /internal/recordatorios`), así que conviene mantener ese cron activo.
- `REEMBOLSO_ANTELACION_MIN_HORAS` (opcional, 0 por defecto): horas de aviso mínimas para que una cancelación del cliente devuelva el dinero.
- Devoluciones: con tarjeta en Wompi se intenta `POST /v1/transactions/{id}/void` (solo está confirmado en la documentación oficial que existe y que aplica a tarjetas;
  el resto —cuerpo, plazos, sandbox— no está documentado: **pruébalo en sandbox antes de producción**). Si falla, o si el pago fue PSE/Nequi, queda en
  *Admin → Devoluciones* para devolverlo desde el panel de Wompi/banco y marcarla «devuelta».

### 5.3 Probar el webhook en local
Wompi no puede llamar a `localhost`. Las pruebas automáticas (`apps/api/tests/pagos.test.js`) usan eventos
firmados calculados con la misma fórmula. Para una prueba real con el sandbox, expón la API con un túnel gratuito
(p. ej. `cloudflared tunnel --url http://localhost:3000` o `ngrok http 3000`), pon `<url-del-túnel>/api/v1/pagos/webhook/wompi`
como URL de eventos de sandbox y `APP_URL=http://localhost:5173`.

### 5.4 Paso a producción
Completa la validación de comercio en Wompi, cambia a llaves `pub_prod_`/`prv_prod_`/`prod_events_`/`prod_integrity_`,
configura la URL de eventos de producción y repite una compra de bajo valor.

## Límites conocidos del plan gratuito

- Rate limiting en memoria: en serverless cada instancia cuenta por separado (protección
  parcial). Mejora futura: almacén compartido.
- Supabase Free: 500 MB, sin backups descargables (haz `pg_dump` periódico por el pooler de sesión).
- Vercel Hobby es para uso no comercial; si el proyecto se comercializa, requiere plan Pro.
- Correo: los avisos y enlaces de cuenta requieren SMTP (p. ej. Brevo/Resend gratis); sin él, no salen.
