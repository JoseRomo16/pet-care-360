# Despliegue a producción — PETCARE 360° (costo $0)

## Topología

<!-- BEGIN topologia-render -->
```
Navegador (PWA) ──HTTPS──▶ Render · Static Site "petcare-web"  (apps/web, rewrite /* → /index.html)
      │
      └──HTTPS (CORS lista blanca)──▶ Render · Web Service "petcare-api" (apps/api, plan Free, Node)
                                            │  rol petcare_app · SSL verificado con la CA de Supabase
                                            ▼
                              Supabase Free (solo PostgreSQL 16)
                              · pooler de transacciones :6543 → API
                              · pooler de sesión :5432 → migraciones (IPv4)
                              · RLS deny-all en todas las tablas (la API REST de Supabase no ve datos)
Brevo (SMTP) ── correos · Wompi (sandbox/producción) ── pagos · Google Identity ── inicio de sesión
GitHub Actions: CI · recordatorios (cron) · keep-alive de Supabase (SELECT 1 cada 3 días)
```

> **Vercel quedó abandonado.** `apps/api/vercel.json`, `apps/api/api/index.js` y `.vercelignore` son restos y no
> intervienen. `apps/web/vercel.json` **tampoco se aplica en producción** (Render no lo lee), pero se conserva
> a propósito: es la fuente de la CSP y las cabeceras que usa `npm run preview:lan` y que se copian al panel de
> Render (sección 3.1). No lo borres sin migrar antes `scripts/preview-lan.mjs`.

**Cómo se publica hoy (resumen vigente):**
1. Cada cambio va en su rama y su pull request; el CI (api, web, e2e) tiene que estar en verde.
2. Si el PR trae una **migración**, el propietario la aplica en Supabase **antes** de integrar y vuelve a ejecutar `db/security/02_supabase_app_role.sql` (Render no aplica migraciones).
3. El propietario integra en `main` (merge, sin squash). **Render publica solo, la API y la web, al integrar en `main`** (se comprobó con los PR #29 y #30); no hay un paso manual de publicación.
4. Se comprueba `GET /api/v1/health`: `{"status":"ok","service":"petcare360-api","migraciones_pendientes":0}`.
Estado: las migraciones **001 a 021** están aplicadas en Supabase (21; no queda ninguna pendiente).

<!-- END topologia-render -->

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

<!-- BEGIN render-api-web -->
## 2. Render — API (Web Service `petcare-api`)

New → Web Service → repo `pet-care-360`, **Root Directory `apps/api`**, Runtime Node, plan **Free**.
Build Command `npm ci`; Start Command `npm start`. Health check path: `/api/v1/health`.

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgresql://petcare_app.<ref>:<clave>@aws-0-<region>.pooler.supabase.com:6543/postgres` (sin `sslmode`) |
| `DATABASE_CA_CERT` | contenido PEM del certificado (multilínea, o con `\n` escapados) |
| `JWT_SECRET` | `openssl rand -hex 32` (≥ 32 caracteres; la app no arranca si es débil) |
| `JWT_EXPIRES` | `1d` |
| `BCRYPT_ROUNDS` | `10` |
| `CORS_ORIGIN` | `https://<petcare-web>.onrender.com` (lista separada por comas; nunca `*`) |
| `TRUST_PROXY` | `1` |
| `DB_POOL_MAX` | `3` (opcional) |
| `CRON_SECRET` | `openssl rand -hex 32` (≥ 32 caracteres). Habilita `POST /api/v1/internal/recordatorios`; sin él, el endpoint no existe (404) |
| `APP_URL` | URL de la web (`https://<petcare-web>.onrender.com`): enlaces de los correos y retorno de Wompi |
| `MAIL_FROM` | Remitente de todos los correos. Valor actual: `"PetCare 360 Soporte" <petcare360.soporte@gmail.com>`; tiene que estar verificado como remitente en Brevo (Senders, domains & dedicated IPs) |
| `SOPORTE_CORREO`, `SOPORTE_NOMBRE` | Buzón de soporte: destino de los avisos de «Necesito ayuda» y valor técnico del «Responder a» de los correos automáticos (esos correos **no se responden**: la regla única está en `apps/api/specs/features/09-notificaciones.md`, «Responder a los correos»). Valores: `petcare360.soporte@gmail.com` y `PetCare 360 Soporte`. Con dominio propio solo se cambian estos valores y `MAIL_FROM` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Brevo. **En Render Free usa `SMTP_PORT=2525`**: el 587 se queda sin respuesta (timeout) porque Render Free bloquea ese puerto de salida |
| `GOOGLE_CLIENT_ID` | el mismo ID de cliente OAuth que usa la web (ver `.env.example`) |
| `PAGOS_PROVEEDOR`, `WOMPI_*` | ver sección 5 |
| `EMPRESA_RAZON_SOCIAL`, `EMPRESA_NIT`, `EMPRESA_DIRECCION`, `EMPRESA_CORREO_CONTACTO` | opcionales: pie legal de los correos (lo vacío se omite; no hay valores por defecto) |
| `SESION_CACHE_TTL_MS` | opcional, `30000`: caché del estado de sesión; un cambio de rol/estado hecho en otra instancia se nota tras este tiempo (`0` = sin caché) |

Comprobación: `https://<petcare-api>.onrender.com/api/v1/health` → `{"status":"ok","service":"petcare360-api","migraciones_pendientes":0}`.
`migraciones_pendientes` es solo la CANTIDAD de archivos de `db/migrations` que no figuran en `schema_migrations`: `0` = la base está al día; `N` = faltan `N` (los nombres salen en el registro de Render como `sistema.migraciones_pendientes`, nunca por `/health`); `null` = todavía no se comprobó o el rol de la API no pudo leer la tabla. Es solo un aviso: `/health` responde siempre `200`, no hay ninguna variable que lo vuelva bloqueante y la API no aplica migraciones por su cuenta (no tiene permisos de DDL). Mientras haya pendientes, o no se pueda leer la tabla, la API vuelve a comprobar cada 5 minutos. Si ves `N` o `null`, mira el registro: aplica las pendientes con `npm run db:migrate` (con la conexión de administración, ver paso 4) o, si el registro pide `GRANT SELECT ON schema_migrations TO petcare_app;`, ejecútalo una vez en el SQL Editor de Supabase.
El servicio Free **se duerme tras 15 min sin tráfico** y la primera petición tarda ~30–60 s en despertarlo.

## 3. Render — Frontend (Static Site `petcare-web`)

New → Static Site → mismo repo, **Root Directory `apps/web`**. Build Command `npm ci && npm run build`;
Publish Directory `dist`. Variable de entorno: `VITE_API_URL=https://<petcare-api>.onrender.com/api/v1`
(pública: nunca secretos; el build falla si falta).

Settings → **Redirects/Rewrites**: `Rewrite`, Source `/*`, Destination `/index.html` (las rutas de la SPA).
Tras desplegar, copia el dominio final a `CORS_ORIGIN` de la API y a los orígenes autorizados de Google (3.2).

### 3.1 Cabeceras (Settings → Headers)

Render no lee `apps/web/vercel.json`, y como el repo no tiene `render.yaml` (un Blueprint no adopta servicios ya
creados; habría que recrearlos) las cabeceras se cargan **a mano** en *Settings → Headers*. Sin ellas
`/manifest.webmanifest` se sirve como binario (`application/octet-stream`) y el navegador no ofrece instalar la PWA.

| Path | Header | Valor |
|---|---|---|
| `/manifest.webmanifest` | `Content-Type` | `application/manifest+json` |
| `/assets/*` | `Cache-Control` | `public, max-age=31536000, immutable` |
| `/sw.js` | `Cache-Control` | `no-cache` |
| `/index.html` | `Cache-Control` | `no-cache` |
| `/*` | `Content-Security-Policy` | `default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; img-src 'self' data:; font-src 'self'; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` |
| `/*` | `X-Content-Type-Options` | `nosniff` |
| `/*` | `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `/*` | `Permissions-Policy` | `camera=(), microphone=(), geolocation=(self)` |
| `/*` | `Strict-Transport-Security` | `max-age=15552000; includeSubDomains` |

Si se cambia `apps/web/vercel.json` (CSP), repite el cambio aquí. Verificación tras guardar:
`curl -sI https://<petcare-web>.onrender.com/manifest.webmanifest` debe mostrar `content-type: application/manifest+json`.

### 3.2 Google OAuth

En Google Cloud Console → Credenciales → ID de cliente OAuth (tipo Web) → **Orígenes de JavaScript autorizados**:
`https://<petcare-web>.onrender.com` (y el dominio propio si lo hay; `http://localhost:5173` para desarrollo).
No se necesitan URI de redirección: se usa Google Identity Services con el botón (token en el navegador).

### 3.3 Puesta en marcha inicial de producción (obligatoria)

Una base recién migrada no tiene datos: sin estos pasos la agenda aparece vacía.
1. **Administrador**: `npm run admin:create` (sección 1, paso 6).
2. **Catálogo mínimo** (en la producción actual ya lo cargó el propietario desde el panel; esto vale para una instalación nueva): entra al panel de administración → *Catálogo* y crea los servicios y planes **iguales a la
   tabla oficial** de la sección 4.1 (nombre, duración, precio, categoría «Estética» para baño y peluquería).
3. **Personal**: crea **al menos un profesional por tipo de servicio** desde *Personal*: un *Médico veterinario*
   (consulta, vacunación, desparasitación) y un *Estilista* (baño y peluquería). Un servicio sin profesional
   `Disponible` no muestra horarios (la API devuelve `motivo_sin_horarios`).
4. Desactiva o borra los registros de prueba antes de abrir al público (lo activo se publica en la portada).
5. Festivos: la API no agenda en festivos de Colombia (se calculan solos, sin configurar nada).

<!-- END render-api-web -->

## 4. GitHub Actions

Settings → Secrets and variables → Actions:

| Secreto | Valor |
|---|---|
| `SUPABASE_KEEPALIVE_URL` | `postgresql://petcare_keepalive.<ref>:<clave>@aws-0-<region>.pooler.supabase.com:5432/postgres` |
| `SUPABASE_CA_CERT` | contenido PEM del certificado |
| `API_URL` | `https://<petcare-api>.onrender.com/api/v1` (sin barra final, debe terminar en `/api/v1`): lo usa el workflow *Recordatorios* |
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
| Plan Integral | $ 330.000 | 90 días | 3 consultas generales, 2 vacunaciones, 3 baños y peluquería, 1 desparasitación |

Los registros de prueba (p. ej. «Plan Básico QA») deben desactivarse o borrarse antes del lanzamiento: lo que esté
activo se publica en la portada.

**Planes anuales desde el panel (orden de carga).** Los anuales ($918.000 y $1.122.000, 365 días) se crean en *Catálogo → Nuevo plan → Tipo de plan: Anual*, **después** de cargar sus planes por periodo:
1. Crea los servicios oficiales.
2. Crea «Plan Básico» (30 días) y «Plan Integral» (90 días) con sus servicios.
3. Crea cada anual: elige el plan base y el panel muestra, **antes de guardar**, lo que incluirá (el base × 12 para 30 días, × 4 para 90). Eso sale de la **vigencia** del base, no de su nombre: `floor(365 ÷ vigencia)`, así que un plan de 100 días daría 3. Pon el precio y el nombre.
4. El anual es una **copia**: después, editar o desactivar el base no lo cambia.
- Un plan que **ya tiene compras** no deja cambiar sus servicios ni sus cantidades (error 409): desactívalo y crea otro con un nombre distinto. Nombre, descripción, precio y estado sí se pueden editar.
- La portada muestra cada anual junto a su plan base: si **desactivas el base**, el anual deja de verse aunque siga activo (el panel lo avisa; no se desactiva solo).
- No se carga nada por código ni desde un PR: todo esto lo hace el propietario desde el panel.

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
5. En Render (servicio `petcare-api`) define: `PAGOS_PROVEEDOR=wompi`, `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`,
   `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET`, y `APP_URL` (URL de la web: Wompi redirige a
   `<APP_URL>/cliente/pagos/<referencia>`). Aplica la migración `008` (`npm run db:migrate`). Las cuatro llaves deben ser
   del mismo ambiente: si se mezclan pruebas y producción, la API no arranca.

### 5.2 Qué probar en sandbox (datos de prueba de Wompi)
- Tarjeta `4242 4242 4242 4242` → aprobada; `4111 1111 1111 1111` → rechazada (cualquier fecha futura y CVC de 3 dígitos).
- Nequi `3991111111` aprobado, `3992222222` rechazado. PSE: «Banco que aprueba» / «Banco que rechaza».
- Verifica: (a) aprobado → plan «Activa» y recibo en *Planes → Historial*; (b) rechazado → plan no se activa;
  (c) cerrar la pestaña tras pagar y volver: el estado se actualiza por webhook; (d) PSE pendiente muestra
  «Estamos confirmando tu pago»; (e) repetir el webhook desde el panel de Wompi no duplica nada; (f) salir de Wompi sin pagar y volver
  por *Mis citas → Ir a pagar* (o *Planes → Historial de pagos*): «Tu pago está pendiente» con «Continuar al pago» (hasta la hora límite); (g) cancelar una cita pagada con tarjeta:
  la devolución queda «Procesada» sin esperar al webhook.

### 5.2 ter Planes anuales y nuevo precio del Integral (migración 015)
- Aplica `npm run db:migrate` **como paso explícito del lanzamiento**: es aditiva e idempotente y no toca suscripciones ni pagos
  existentes (ver `apps/api/specs/features/04-suscripciones.md`). Cambia el Plan Integral a $330.000 y crea Básico Anual ($918.000) e
  Integral Anual ($1.122.000). Ya está registrada en Supabase, pero **no creó los planes anuales** en producción (dependen de «Plan Básico» y «Plan Integral», que allí no existen): el catálogo oficial se crea desde el panel de administración (sección 5.2).
- La portada lee los precios de `GET /catalogo/publico`; si la API no responde muestra una copia estática con los mismos valores.

### 5.2 bis Atenciones individuales y devoluciones (migraciones 012 y 013)
- Aplica `npm run db:migrate` (012: pago por cita y estado «Pendiente de pago»; 013: tabla `devolucion`). Son aditivas e idempotentes.
- El horario de una atención por pagar se retiene `PAGOS_EXPIRA_MIN` minutos; se libera al consultar disponibilidad y en el cron
  (`POST /internal/recordatorios`), así que conviene mantener ese cron activo.
- ~~`REEMBOLSO_ANTELACION_MIN_HORAS`~~ (retirada en el QA PR A): el cliente cancela hasta `CITA_CANCELAR_ANTELACION_MIN` antes y siempre se le devuelve; el equipo que cancela antes de la visita siempre devuelve.
- Devoluciones: con tarjeta en Wompi se intenta `POST /v1/transactions/{id}/void` (solo está confirmado en la documentación oficial que existe y que aplica a tarjetas;
  el resto —cuerpo, plazos, sandbox— no está documentado: **pruébalo en sandbox antes de producción**). Wompi responde al «anular» con la transacción todavía `APPROVED` y la deja `VOIDED`
  un instante después, y el webhook `VOIDED` puede tardar o no llegar: la API **consulta la transacción** para decidir y, cada 30 minutos, el cron (`POST /internal/recordatorios`) concilia las que quedaron
  en proceso, así que **el cron debe estar activo**. Si Wompi rechaza la anulación, o si el pago fue PSE/Nequi, queda en *Admin → Devoluciones* para devolverlo desde el panel de Wompi/banco y marcarla
  «devuelta» (si Wompi ya la había anulado, el sistema lo detecta y no la devuelvas otra vez).

### 5.3 Probar el webhook en local
Wompi no puede llamar a `localhost`. Las pruebas automáticas (`apps/api/tests/pagos.test.js`) usan eventos
firmados calculados con la misma fórmula. Para una prueba real con el sandbox, expón la API con un túnel gratuito
(p. ej. `cloudflared tunnel --url http://localhost:3000` o `ngrok http 3000`), pon `<url-del-túnel>/api/v1/pagos/webhook/wompi`
como URL de eventos de sandbox y `APP_URL=http://localhost:5173`.

### 5.4 Paso a producción
Completa la validación de comercio en Wompi, cambia a llaves `pub_prod_`/`prv_prod_`/`prod_events_`/`prod_integrity_`,
configura la URL de eventos de producción y repite una compra de bajo valor.

<!-- BEGIN limites-render -->
## Límites conocidos del plan gratuito

- **Render Free (API)**: se duerme tras 15 min sin tráfico (primer acceso lento) y comparte 750 horas/mes por
  espacio de trabajo entre todos sus servicios Free; el cron de recordatorios (07:00–20:59 Bogotá) ya está acotado
  para no gastarlas de noche. Los sitios estáticos no consumen esas horas.
- **Supabase Free**: 500 MB; **pausa el proyecto tras 1 semana sin actividad** (lo evita el workflow
  *keep-alive*) y **no hace copias de seguridad automáticas**: haz `pg_dump` periódico por el pooler de sesión.
- **GitHub Actions**: desactiva los workflows programados tras **60 días sin actividad** en el repositorio
  (recordatorios y keep-alive dejarían de correr): reactívalos en la pestaña Actions o haz un commit.
- Rate limiting en memoria: una sola instancia en Render, pero se reinicia al dormirse (protección parcial).
- Correo: Brevo gratis tiene tope diario de envíos; usa `SMTP_PORT=2525` en Render Free.
- **Rotación de secretos**: rota `JWT_SECRET` (cierra todas las sesiones), `CRON_SECRET` (actualízalo a la vez en la
  API y en el secreto de GitHub), las claves de `petcare_app`/`petcare_keepalive`, la clave SMTP y las llaves de
  Wompi cada 6–12 meses, y de inmediato si alguna se filtró (chat, captura, commit). Nunca los guardes en el repo.
<!-- END limites-render -->

## Variables nuevas del QA PR A (visita segura)

| Variable | Valor | Para qué |
|---|---|---|
| `CITA_CANCELAR_ANTELACION_MIN` | `120` (defecto) | Minutos antes de la visita hasta los que el cliente puede cancelar desde la app. |
| `CITA_NO_ATENDIDA_ESPERA_MIN` | `15` (defecto) | Espera del profesional antes de poder marcar «No atendida». |
| `POLITICA_NO_ATENDIDA_ACTIVA` | `true` (defecto, también en producción) | Política de inasistencia (Realizada desde la hora de inicio, «No atendida» tras la espera con nota, el uso se descuenta si el cliente no estuvo). **Activa por decisión del propietario**; `false` es solo un interruptor de emergencia que vuelve al comportamiento anterior. **Sigue pendiente la revisión legal de los Términos** (Ley 1480 de 2011) antes de abrir al público. La cancelación a 2 horas y los motivos de cancelación no dependen del interruptor. |
| `ADMIN_AVISOS_CORREO` | **configurar en Render** (ver «Migración 018») | Correo de la administración al que llegan los avisos operativos: un uso devuelto que cae en un plan ya vencido y un profesional que avisa «no puedo atenderla». |

Pasos: aplicar la migración `016_inasistencias.sql` (idempotente) antes de desplegar la API. Los **Términos suben a la versión 2026-12-27**: todos los usuarios deberán aceptarlos de nuevo en su próximo ingreso (la Política de datos y las autorizaciones no cambian). Siguen los avisos «POR COMPLETAR» de `legal/responsable.ts`.

## Salud y pulido del QA PR D (sin migración ni variables)

> **Integrado (#29, 28 de diciembre).** No tuvo migración ni variables nuevas.

**La lista de vacunas debe revisarla un veterinario antes de abrir la plataforma al público.** Es una **propuesta técnica, no criterio clínico**: al registrar una
vacunación el profesional elige la vacuna de una lista (primero las que la mascota ya tiene) y, por especie, se ofrecen los nombres comunes de
`apps/web/src/lib/vacunas.ts` (`COMUNES`: Canino, Felino y Otro). Quien revise debe confirmar o ajustar los nombres y qué especie lleva cada vacuna, y cualquier cambio se hace
**solo en ese archivo**. Mientras no se revise, el profesional siempre puede escribir otra vacuna con «Otra (escribir el nombre)», así que **no bloquea la integración del #29**;
sí debe quedar resuelto antes de abrir al público. Las vacunas ya registradas no cambian y la tarjeta «Vacuna vencida» del cliente solo usa lo que el veterinario registró.

## Migración 021 de «Necesito ayuda» (solicitudes y bandeja del administrador)

> **Estado: integrado (#30, 28 de diciembre).** La 021 y los permisos de `02_supabase_app_role.sql` se aplicaron en Supabase antes de integrar (21 migraciones) y el propietario probó la función con los tres roles. El orden de abajo se conserva como procedimiento para una base nueva y como modelo para la próxima migración. **La retención sigue apagada** (ver más abajo).

> **Orden obligatorio: aplica la migración `021_ayuda_solicitudes.sql` Y `db/security/02_supabase_app_role.sql` en Supabase ANTES de integrar el PR.** La API nueva guarda las solicitudes
> en las tablas `soporte_solicitud` y `soporte_mensaje`; sin ellas, **el formulario «Necesito ayuda» y la bandeja fallan** (el resto de la app sigue funcionando, y `/health` muestra 1 migración pendiente).
> La 021 es aditiva e idempotente (`CREATE TABLE/INDEX IF NOT EXISTS`; no toca ninguna tabla existente; RLS activo en las dos; el `GRANT` a `petcare_app` solo corre si el rol existe).
> Se aplica **después** de la 020. El PR no ejecutaba nada en producción: lo aplicó el propietario.

**Orden de lanzamiento (lo ejecuta el propietario):**
1. Aplicar la 021 con `npm run db:migrate` desde `apps/api` (con `DATABASE_URL` de Supabase) y comprobar que `schema_migrations` la registró.
2. **Volver a ejecutar `db/security/02_supabase_app_role.sql`** en el SQL Editor de Supabase (es idempotente): `petcare_app` necesita permisos sobre las dos tablas nuevas.
3. Verificar (solo lectura) que las tablas tienen RLS y que `petcare_app` puede usarlas:
   ```sql
   SELECT c.relname, c.relrowsecurity,
          has_table_privilege('petcare_app', c.oid, 'SELECT,INSERT,UPDATE,DELETE') AS app_ok
     FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relname IN ('soporte_solicitud','soporte_mensaje');
   SELECT has_sequence_privilege('petcare_app', 'soporte_solicitud_id_solicitud_seq', 'USAGE') AND
          has_sequence_privilege('petcare_app', 'soporte_mensaje_id_mensaje_seq', 'USAGE') AS secuencias_ok;
   ```
   Las dos filas deben decir `relrowsecurity = true` y `app_ok = true`, y `secuencias_ok = true`.
4. Integrar (Render despliega la API y luego la web).

**Variables (todas opcionales; valores por defecto entre paréntesis; ver `apps/api/.env.example`):** el aviso de cada solicitud nueva llega a `SOPORTE_CORREO`. Topes por persona: `AYUDA_MAX_ABIERTAS` (3), `AYUDA_MAX_NUEVAS_DIA` (5),
`AYUDA_DATOS_MAX_ABIERTAS` (10) y `AYUDA_DATOS_MAX_NUEVAS_DIA` (10) para «Mis datos personales», `AYUDA_MAX_MENSAJES_SOLICITUD` (20), `AYUDA_MAX_MENSAJES_DIA` (30); por IP: `AYUDA_LIMITE_IP_MAX` (10 cada 15 min);
avisos a soporte por hora: `AYUDA_AVISOS_MAX_HORA` (30; confirma el cupo diario de tu cuenta de Brevo); `AYUDA_AUTOCIERRE_DIAS` (14; 0 = nunca).

**Retención: APAGADA.** `AYUDA_RETENCION_MESES` y `AYUDA_RETENCION_DATOS_MESES` **no tienen valor por defecto**: sin ellas (o en 0) **no se borra nada**. No las configures hasta que el abogado fije los plazos
(la propuesta es 12 y 24 meses, en `docs/legal/PROPUESTA_POLITICA_AYUDA.md`). Para ver qué haría **sin modificar nada** (cuenta lo que cerraría el cierre automático y lo que borraría la retención): `npm run ayuda:mantenimiento -- --simulacro` desde `apps/api`
(o `{"simulacro_ayuda": true}` en el cuerpo de `POST /internal/recordatorios`). El cierre automático y la retención corren con el planificador de recordatorios (cada 30 minutos); no hace falta un cron nuevo.

**Revertir:** `git revert` del PR. Las dos tablas quedan en la base sin usarse (no estorban); no hay nada que deshacer en producción.

## Migración 020 de Finanzas PR 2 (profesionales)

> **Estado: integrado (#28) y aplicada en Supabase** (20 migraciones en ese momento; hoy son 21). El orden de abajo es el procedimiento que se siguió y sirve para una base nueva.

> **Orden obligatorio: aplica la migración `020_produccion_profesional.sql` en Supabase ANTES de integrar el PR.** La API nueva escribe en las tablas nuevas
> al comprar un plan y al cerrar una visita (`Realizada` o «Cliente ausente»); sin ellas, **comprar un plan y marcar una visita como realizada fallan**. La 020 es aditiva e
> idempotente (`IF NOT EXISTS`; agrega `personal.porcentaje_pago` y crea `suscripcion_valor`, `liquidacion` y `produccion` con RLS). Se aplica **después** de la 019
> (el PR depende del de Finanzas PR 1). Este PR **no** ejecuta nada en producción.

**Orden de lanzamiento (lo ejecuta el propietario):**
1. Aplicar la 020 con `npm run db:migrate` desde `apps/api` (con `DATABASE_URL` de Supabase) y comprobar que `schema_migrations` la registró.
2. **Volver a ejecutar `db/security/02_supabase_app_role.sql`** en el SQL Editor de Supabase: hay tablas nuevas y `petcare_app` necesita permisos sobre ellas
   (es idempotente). Comprobar que las tres tablas nuevas tienen RLS activo.
3. Integrar (Render despliega la API y luego la web).
4. En **Personal → Editar**, definir el **Porcentaje de pago** de cada profesional (sin porcentaje, Finanzas muestra «Sin definir» y no calcula su pago).
5. Solo si ya hay visitas hechas antes de esta versión: `npm run finanzas:rellenar` (simulacro: solo cuenta) y, si el conteo es el esperado, `npm run finanzas:rellenar -- --aplicar`.
   Usa los precios y el contenido **actuales** de los planes comprados antes de la 020 (no se guardaron al comprar). Marca el modo de cada fila según su pago: si hay
   pagos reales anteriores, márcalos antes como se explica en la sección de la 019. **Nunca lo corre la automatización.**
No hay variables nuevas. Las compras de plan hechas **después** de aplicar la 020 guardan su valor y no dependen del script.

## Migración 019 de Finanzas PR 1 (ingresos)

> **Estado: integrado (#27) y aplicada en Supabase.** El orden de abajo es el procedimiento que se siguió y sirve para una base nueva.

> **Orden obligatorio: aplica la migración `019_pagos_prueba.sql` en Supabase ANTES de integrar el PR.** La API nueva escribe
> `pago.es_prueba` al crear cada checkout; sin la columna, **comprar un plan o pagar una atención falla**. La 019 es aditiva e idempotente
> (agrega la columna solo si no existe y crea dos índices `IF NOT EXISTS`) y no se puede aplicar dos veces con efecto: volver a correrla no
> cambia ningún pago. Aplícala con `npm run db:migrate` desde `apps/api` (con `DATABASE_URL` de Supabase) y comprueba que `schema_migrations`
> la registró. No hay tablas nuevas, así que **no hace falta volver a ejecutar** `db/security/02_supabase_app_role.sql` (los permisos de `petcare_app`
> cubren la tabla completa). Sin variables nuevas.

**Qué hace la migración con los pagos que ya existen:** los marca como **de prueba** (`es_prueba = TRUE`), porque hasta hoy solo se ha usado el sandbox
de Wompi. Los pagos nuevos nacen con la marca del modo en que estén: `TRUE` si la API usa la pasarela simulada o una llave `pub_test_…`, `FALSE` con
llaves reales (`pub_prod_…`). Finanzas muestra **solo los pagos del modo activo** y, en modo prueba, un aviso fijo («Estás viendo pagos de prueba, no dinero real»).

**Si ya cobraste dinero real antes de esta migración** (solo en ese caso; esta PR no ejecuta nada de esto en producción): sus pagos quedaron marcados como de
prueba y no aparecerán en Finanzas con llaves reales. Para corregirlo, en el SQL Editor de Supabase, **después de aplicar la 019**:

1. Revisa qué hay: `SELECT id_pago, referencia, valor, estado, proveedor, fecha_pago FROM pago ORDER BY fecha_pago;`
2. Los reales son los de `proveedor = 'wompi'` cuya `referencia` corresponde a una transacción de **producción** (compárala con el panel de Wompi en modo producción).
3. Márcalos: `UPDATE pago SET es_prueba = FALSE WHERE id_pago IN (…ids revisados…);` y comprueba el resultado con la misma consulta.

Si todos tus pagos son de sandbox (lo esperado), no hagas nada: al pasar a llaves reales Finanzas arranca en cero.

**La 019 se aplica justo antes de integrar el #27** (en la misma sesión, sin dejar horas ni días entre una cosa y otra). Entre la migración y el despliegue sigue
corriendo el **código anterior, que no conoce `es_prueba`**: cada checkout que cree en ese rato nace con el valor por defecto `FALSE` («dinero real»), aunque sea un
pago de sandbox, y Finanzas lo sumaría como una venta real al pasar a llaves reales. Por eso, entre aplicar la 019 y ver la API nueva desplegada, **no hagas ni dejes
hacer pagos de prueba**. Cuando el despliegue termine, revisa con esta consulta de **solo lectura** si quedó alguno:

```sql
-- Pagos marcados como REALES. Mientras las llaves de Wompi sean de sandbox (pub_test_) no debería haber ninguno.
SELECT id_pago, referencia, proveedor, valor, estado, fecha_pago, es_prueba
  FROM pago
 WHERE es_prueba = FALSE
 ORDER BY fecha_pago DESC;
```

Esperado mientras uses el sandbox: **0 filas**. Si aparece alguna, es un pago creado en esa ventana: compara su `referencia` con el panel de Wompi (modo pruebas) y,
solo si confirmas que es de sandbox, márcalo con `UPDATE pago SET es_prueba = TRUE WHERE id_pago IN (…ids revisados…);` y repite la consulta. No lo corrijas sin revisar cada fila.

**Orden de salida:** 1) aplicar la 019; 2) integrar el #27 enseguida (Render despliega la API y la web); 3) correr la consulta de arriba; 4) abrir `/admin/finanzas`. Como la API
nueva escribe la columna y la web nueva solo lee de la API, desplegarlas en cualquier orden no rompe nada una vez aplicada la 019; el único riesgo es el de la ventana descrita.

## Migración 018 del QA PR C (roles conectados)

> **Estado: integrado (#26) y aplicada en Supabase.** El orden de abajo es el procedimiento que se siguió y sirve para una base nueva.

> **Orden obligatorio: aplica la migración `018_profesional_no_puede.sql` en Supabase ANTES de integrar el PR.** La API nueva lee
> `cita.no_puede_en` al listar citas; sin la columna, `GET /citas` falla. La 018 es aditiva e idempotente
> (`ADD COLUMN IF NOT EXISTS`, dos columnas nulas), así que **también funciona con el código anterior**. Aplícala con
> `npm run db:migrate` desde `apps/api` y comprueba que `schema_migrations` la registró.

> **Configura `ADMIN_AVISOS_CORREO` en Render (variable de entorno de la API) para recibir esos avisos.** Sin ella, cuando un
> profesional avisa «no puedo atenderla» **nadie recibe correo**: el aviso queda guardado y se ve en el panel (chip «Avisó que no
> puede» y alerta en la cita), pero la administración solo se entera si abre el panel. Con la variable definida llega un correo por
> cada aviso (también el segundo aviso de una misma cita, tras reasignarla o reprogramarla). Es un correo, no una lista. Tras
> cambiarla, reinicia la API (Render lo hace al guardar la variable).
>
> **Reglas de tiempo del aviso:** «No puedo atenderla» y «Cambiar profesional» solo se ofrecen **antes de la hora de inicio**; con la
> visita ya empezada la API responde `CITA_YA_INICIADA` y la web oculta los botones.

## Variables nuevas del QA PR B (solo Pasto, reservas con 2 horas y traslado)

> **Estado: integrado (#22) y la migración 017 aplicada en Supabase.** El orden de abajo es el procedimiento que se siguió y sirve para una base nueva.

> **Orden obligatorio: aplica la migración `017_ciudad_atencion.sql` en Supabase ANTES de integrar el PR.** Render publica la API
> al integrar y la API nueva escribe y lee `cita.ciudad_atencion`; sin la columna, agendar falla. La 017 es idempotente y
> aditiva (`ADD COLUMN IF NOT EXISTS … DEFAULT 'Pasto'`, sin nulos), así que **también funciona con el código anterior** mientras
> se despliega. Aplícala con `npm run db:migrate` desde `apps/api` (con `DATABASE_URL` de Supabase) y comprueba que
> `schema_migrations` la registró.

| Variable (API, Render) | Valor | Para qué |
|---|---|---|
| `CIUDADES_COBERTURA` | `Pasto` (defecto) | Ciudades donde se atiende, separadas por comas. Agregar una ciudad **no requiere código**: se agrega aquí y se reinicia la API. Se compara sin importar mayúsculas, tildes ni espacios. La web la lee de `GET /api/v1/configuracion` (no se repite en el front). |
| `CITA_ANTELACION_MIN` | `120` (defecto) | Anticipación mínima para reservar o reprogramar una visita. Solo el administrador puede saltársela. No aplica a la compra de planes ni a un pago aprobado tarde. |
| `CITA_TRASLADO_MIN` | `30` (defecto; `0` lo desactiva) | Tiempo entre el fin de una visita y el inicio de la siguiente del **mismo profesional**. No se suma a la duración que ve el cliente ni se exige tras la última visita del día. Lo respeta también el administrador. |

No hay variables nuevas en la web: la lista de ciudades y los minutos llegan por `GET /api/v1/configuracion` (público, con caché de 5 minutos).

**Capacidad por profesional** (jornada 08:00–18:00, mínimo 30 minutos de traslado entre visitas): baja de 10 a 7 consultas o baños al día y de 20 a 10 vacunaciones o desparasitaciones. Un equipo de 2 profesionales de cada tipo da 14 consultas/baños y 20 vacunaciones al día. Si hace falta más cupo, se contrata otro profesional o se baja `CITA_TRASLADO_MIN`.

**Versiones legales:** los **Términos** y la **Política de datos** suben a `2026-12-28`. Deberán aceptar de nuevo, en su próximo ingreso, **todos los usuarios con cuenta** los Términos y la autorización de datos personales (la autorización de datos de las mascotas no cambia y no se vuelve a pedir). Las cuentas demo del seed (administrador, cliente y los dos profesionales) ya traen las versiones nuevas y no se vuelven a preguntar. Si el despliegue se hace otro día, ajusta la fecha en `legal/responsable.ts` y `versiones.js` (deben coincidir).

**Datos de contacto y sitio:** `apps/web/src/landing/contacto.ts` define `sitioUrl` (hoy `https://petcare-web-765h.onrender.com`; con dominio propio, cámbiala solo ahí) y el correo de soporte; el canonical, `og:*`, el JSON-LD, `robots.txt` y `sitemap.xml` se generan desde esa URL al compilar. Teléfono y WhatsApp siguen vacíos (no se muestran) y en `legal/responsable.ts` siguen «POR COMPLETAR»: razón social, NIT, domicilio, teléfono, horario y registro RNBD (solo avisa, no bloquea).
