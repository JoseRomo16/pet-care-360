# Pruebas E2E en navegador (Playwright)

Cubren los flujos críticos con un navegador real y **correo real** (Mailpit):

| Archivo | Flujo |
|---|---|
| `registro.spec.ts` | Registro con consentimientos obligatorios, activación por el enlace del correo, acceso bloqueado antes de activar, enlace de un solo uso |
| `profesional.spec.ts` | Profesional creado por la administración: invitación por correo, elige su contraseña (requisitos en vivo, ojo «Mostrar contraseña») y entra |
| `sesion.spec.ts` | Entrar/salir por rol (admin, cliente, 2 personal), contraseña incorrecta, re-aceptación de documentos legales |
| `cliente.spec.ts` | Autorización de salud en la primera mascota, agendar cita de punta a punta, pago de un plan con la pasarela simulada hasta «Plan activado» |
| `pago-pendiente.spec.ts` | Pago sin terminar: «Ir a pagar» lleva a «Tu pago está pendiente» con «Continuar al pago» (misma referencia, cita y plan; la pasarela se simula con rutas del navegador, sin salir a Wompi) y, vencido, lo explica y ofrece otro horario o volver al plan; la cita cancelada por pago conserva las indicaciones del cliente y no marca «Programada» |
| `personal.spec.ts` | El personal avisa «voy en camino»: lo ve el cliente y llega el correo |
| `tema.spec.ts` | Modo oscuro: botón, persistencia tras recargar y preferencia del sistema |
| `contrasena.spec.ts` | Registro: una contraseña de 16 caracteres se rechaza con el mensaje «Usa máximo 15 caracteres» y una de 15 se acepta |
| `recuperacion.spec.ts` | Recuperar contraseña: enlace por Mailpit, nueva contraseña, la anterior deja de servir y el enlace es de un solo uso |
| `foto.spec.ts` | Foto de perfil: rechaza un archivo que no es imagen, sube un PNG diminuto, persiste tras recargar y se quita |
| `publicas.spec.ts` | Portada, `/privacidad`, `/terminos`, `/ayuda` (con el correo de soporte) y redirección a `/acceso` de las rutas protegidas |
| `clientes-admin.spec.ts` | Administrador: buscar un cliente (sin tildes), ficha, cita y vuelta con la búsqueda intacta; agendar con la mascota elegida, abrir su devolución, sin resultados, 404 y llegada desde el celular |
| `reservas.spec.ts` | QA PR B: formato de celular y documento en el registro (se guardan normalizados, la ciudad no es texto libre), aviso «solo atendemos en Pasto» al agendar, ciudad antigua conservada en el perfil, primer día con 2 h de anticipación, el diálogo de reprogramar abre en el día de la cita, Términos/Política con datos pendientes y canal de contacto visible |

Proyectos: `chromium` (escritorio, todo) y `movil` (Pixel 7 emulado, solo `registro`, `cliente` y `recuperacion`).

## Requisitos

- Node 22 y `npm ci` en `apps/web` (instala también `pg`, usado para preparar datos).
- **Docker** con PostgreSQL en `localhost:5432` (usuario/clave `petcare`, el contenedor `petcare360-db` del `docker-compose` de la API) y **Mailpit** (`docker compose up -d mailpit` en `apps/api`: SMTP `localhost:1025`, API/UI `http://localhost:8025`).
- Chromium: `npm run e2e:install` (una vez).

## Ejecutar

```bash
npm run e2e                                  # todo (2 workers)
npm run e2e -- --project=chromium e2e/tema.spec.ts
npm run e2e:ui                               # modo interactivo
npx playwright show-report                   # último informe HTML
```

## Aislamiento (no toca desarrollo)

Playwright levanta su propia pila y la apaga al terminar (si ya está corriendo en local, la reutiliza):

- Base **`petcare360_e2e`**: `global-setup.ts` la crea si falta, y en cada ejecución migra desde cero y siembra (`migrate --reset` + `seed`, protegidos por el guard de «solo base local»). Nunca usa `petcare360`.
- API en **:3100** (`NODE_ENV=development`, pagos `simulada`, SMTP a Mailpit, `CORS_ORIGIN`/`APP_URL` = web E2E) y la web (build de producción + `vite preview`, en `dist-e2e/`) en **:5273**. No interfiere con :3000 / :5173.
- `E2E_SIN_LIMITES=1` relaja los límites de peticiones de la API **solo fuera de producción** (en producción se ignora). Sin él, el límite de 10 inicios de sesión/15 min haría fallar la suite.
- Cada prueba usa correos y documentos únicos (`@e2e.test`), así que corren en paralelo sin pisarse. Los correos se leen de Mailpit por su API REST; no se usa el `token_dev`.

Variables opcionales: `E2E_DB_BASE_URL` (por defecto `postgres://petcare:petcare@127.0.0.1:5432`), `E2E_DATABASE_URL`, `MAILPIT_URL`, `MAILPIT_SMTP_PORT`.

## Repetir y probar el calendario

- **Dos corridas sobre la misma base:** la segunda con `E2E_SIN_REINICIAR=1` (no migra ni siembra). Las pruebas eligen un día con horarios libres (`support/calendario.ts`) y, al crear citas por la API, pasan al siguiente hueco real si el pedido está ocupado.
- **Todo un año como «hoy»:** `E2E_ANUAL=1 npm run e2e -- --project=chromium e2e/calendario.spec.ts`. El CI la corre cada lunes sobre `main`, junto con el resto de la suite.
- En un equipo de 4 hilos no subas de 2 workers: Chromium satura la CPU y las pruebas fallan por tiempo.

## Depurar fallos

Al fallar se guardan captura y *trace* en `test-results/` (`npx playwright show-trace <trace.zip>`). En CI el informe HTML se sube como artefacto `playwright-report`.
