# Informe de auditoría de seguridad — PETCARE 360° API

**Proyecto:** PETCARE 360° — backend REST (v0.1)
**Fecha:** 2026-12-10
**Alcance:** backend Node.js/Express + PostgreSQL de este repositorio.
**Fuera de alcance (aún no existen):** frontend (app móvil / portal web), despliegue en
producción, pasarela de pago real, envío de correos.

> Nota de honestidad: la aplicación no está desplegada ni tiene frontend. Por eso los
> hallazgos y arreglos son del backend; los puntos que dependen del navegador o de la
> infraestructura se marcan como **pendientes** con su guía, no como "corregidos".

## 1. Metodología

Revisión de código y configuración, análisis de dependencias (`npm audit`), escaneo
del historial de Git en busca de secretos, revisión de patrones de riesgo (inyección,
`eval`, logging sensible) y pruebas automatizadas de las protecciones (Vitest +
Supertest). Clasificación de riesgo: Crítico / Alto / Medio / Bajo.

## 2. Resumen ejecutivo

Se identificaron **13 hallazgos** (0 críticos, 4 altos, 7 medios, 2 bajos), todos los
aplicables al backend **corregidos y verificados con pruebas**. La base ya era sólida
(SQL parametrizado, hash bcrypt, autorización por rol, verificación en servidor); el
trabajo reforzó autenticación, capa web, base de datos, dependencias y monitoreo.

Estado final: **0 vulnerabilidades** (`npm audit`, producción y desarrollo) y **32/32
pruebas en verde**, de ellas 8 específicas de seguridad.

## 3. Hallazgos y arreglos

| # | Hallazgo | Riesgo | Estado | Corrección |
|---|----------|--------|--------|-----------|
| H-01 | Dependencia `zod` con CVE de agotamiento de memoria (GHSA-mrhx-c7xc-m3w5) | Alto | Corregido | Actualización a `zod@4.6.7`; además límites `.max()` en colecciones y cuerpo de 100 KB |
| H-02 | Sin límite de peticiones (fuerza bruta en login, abuso de API) | Alto | Corregido | `express-rate-limit`: global (300/15 min) y estricto en `/auth` (10/15 min) |
| H-03 | `JWT_SECRET` podía quedar con el valor por defecto o ser débil | Alto | Corregido | En producción la app rechaza arrancar con el default o con < 32 caracteres |
| H-04 | Conexión a BD como superusuario/dueño del esquema | Alto | Corregido (guía) | Script `db/security/01_app_role.sql`: rol `petcare_app` sin DDL; documentado su uso en prod |
| H-05 | CORS abierto (`*`) | Medio | Corregido | Lista blanca por `CORS_ORIGIN`; en producción se prohíbe `*` |
| H-06 | Posible *mass-assignment* (campos no declarados, p. ej. `rol`) | Medio | Corregido | Esquemas `zod` `.strict()` que rechazan claves desconocidas |
| H-07 | No existía recuperación de contraseña segura | Medio | Corregido | Tokens aleatorios, **hasheados** (SHA-256), de **un solo uso** y con **caducidad** (30 min); respuesta que no revela si el correo existe |
| H-08 | Sin forzado de HTTPS | Medio | Corregido (activa en prod) | Middleware `httpsOnly` + `trust proxy`; HSTS en cabeceras |
| H-09 | Sin registro de eventos de seguridad | Medio | Corregido | Logger de accesos y de eventos (login fallido, 401/403, rate-limit, reset) sin datos sensibles |
| H-10 | Política de contraseña débil (solo longitud) | Medio | Corregido | Mínimo 8 + al menos una letra y un número |
| H-11 | Cuerpo de petición amplio (1 MB) | Medio | Corregido | Límite reducido a 100 KB |
| H-12 | Cabeceras de seguridad incompletas | Bajo | Corregido | `helmet` con CSP `default-src 'none'`, HSTS, `no-referrer`, `nosniff`; `X-Powered-By` desactivado |
| H-13 | Migraciones no idempotentes (riesgo operativo) | Bajo | Corregido | Tabla `schema_migrations`; `db:migrate` reejecutable sin romper |

## 4. Controles verificados (ya correctos, sin cambio)

- **Inyección SQL:** todas las consultas usan parámetros `$1…$n`; la única
  interpolación en cadenas SQL son listas de columnas constantes del servidor, no
  entrada de usuario. Sin hallazgos.
- **Contraseñas:** se almacena solo el hash bcrypt; ningún endpoint devuelve
  `contrasena_hash` (verificado por prueba).
- **Autorización:** por rol (`requireRole`) y por propiedad del recurso (un cliente
  solo ve/modifica lo suyo; acceso ajeno responde 404).
- **Pagos y permisos:** se verifican en el servidor (la contratación valida en BD la
  propiedad de la mascota y el estado del plan; el precio proviene del plan, no del
  cliente). No manipulables desde el navegador.
- **Secretos:** `.env` nunca estuvo versionado; sin secretos en el historial de Git;
  sin archivos sensibles (`.pem`, `.key`) en el árbol. No hubo claves que rotar.
- **Modo producción:** el manejador de errores no filtra el stack en producción.
- **Código peligroso:** sin `eval`, `child_process` ni logging de datos sensibles.

## 5. Pruebas realizadas

`npm test` — **32 pruebas, 32 en verde.** Suite de seguridad (`tests/security.test.js`):

1. Rechazo de campos desconocidos (intento de enviar `rol: Administrador` → 400).
2. Política de contraseña (contraseña sin número → 400).
3. Cabeceras de seguridad presentes y `X-Powered-By` ausente.
4. El hash de contraseña nunca aparece en las respuestas.
5. Recuperación: flujo completo (solicitar → restablecer → entrar con la nueva clave).
6. Token de recuperación de un solo uso (segundo intento → 422).
7. `forgot-password` no revela si el correo existe.
8. Rechazo de token de recuperación inválido.

Más las 24 pruebas funcionales que validan autorización por rol y aislamiento de datos.

## 6. Riesgos residuales y pendientes

Dependen del frontend o del despliegue, que aún no existen:

- **XSS (salida):** la API responde JSON (`default-src 'none'`, `nosniff`). El escape
  en el render es responsabilidad del frontend cuando exista; el backend almacena el
  texto tal cual (lo correcto es escapar en la salida, no mutilar en la entrada).
- **CSRF:** la API es *stateless* con token en la cabecera `Authorization`; el
  navegador no adjunta esa cabecera automáticamente, por lo que **no es vulnerable a
  CSRF**. Solo aplicaría si se migra a sesiones por cookie, caso en el que se usaría
  cookie `SameSite=Strict; Secure; HttpOnly` + token anti-CSRF.
- **Subida de archivos:** no hay endpoints de carga en v0.1. Cuando se agreguen, se
  validará tipo (MIME real), tamaño y se almacenará fuera de la raíz web.
- **TLS real, gestor de secretos, WAF, backups cifrados:** responsabilidad de la
  plataforma de despliegue (Render/Railway/etc.).
- **2FA y bloqueo progresivo de cuenta:** mejora futura sobre el rate limiting actual.
- **Dependencias dev:** `0 vulnerabilidades` hoy; mantener `npm audit` en CI.

## 7. Recomendaciones operativas

1. En producción, conectar la API con el rol `petcare_app` (no superusuario).
2. Generar `JWT_SECRET` con `openssl rand -hex 32` y guardarlo en el gestor de
   secretos de la plataforma, nunca en el repo.
3. Definir `CORS_ORIGIN` con los dominios reales del frontend.
4. Ejecutar `npm audit` y las pruebas en cada integración (CI).
5. Centralizar los logs de seguridad en el proveedor y alertar sobre picos de
   `login_fallido` y `rate_limit`.
