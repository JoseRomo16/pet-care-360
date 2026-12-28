# Tareas — v0.1 (spec → implementación)

Cada tarea referencia su feature/criterio. `[x]` = hecha, `[ ]` = pendiente.

## T0 · Scaffold
- [x] T0.1 package.json (ESM, scripts, deps)
- [x] T0.2 .env.example, .gitignore, docker-compose (PostgreSQL 16)
- [x] T0.3 config/env.js, config/db.js (pool + withTransaction)
- [x] T0.4 utils: AppError, jwt, password
- [x] T0.5 middleware: auth, validate, error
- [x] T0.6 app.js, server.js, runner db:migrate / db:seed

## T1 · Datos
- [x] T1.1 migrations/001_init.sql fiel al diccionario (13 tablas, CHECK, FK, índices)
- [x] T1.2 seed.sql (admin, personal veterinario, planes, servicios, plan_servicio)

## T2 · Auth (RF-01, RF-02 · CP-01, CP-02)
- [x] T2.1 schema zod register/login
- [x] T2.2 service: register (bcrypt, consentimiento, únicos), login, me
- [x] T2.3 controller + routes
- [x] T2.4 pruebas auth

## T3 · Mascotas (RF-03 · CP-03)
- [x] T3.1 schema + service (scoping por id_usuario del token)
- [x] T3.2 controller + routes (CRUD + baja lógica)
- [x] T3.3 pruebas (registro, aislamiento entre clientes)

## T4 · Catálogo (RF-04, RF-10)
- [x] T4.1 service planes/servicios (+ PLAN_SERVICIO)
- [x] T4.2 controller + routes (lectura autenticada, escritura Admin)
- [x] T4.3 pruebas (consulta cliente, escritura restringida)

## T5 · Suscripciones (RF-05, RF-11 · CP-04)
- [x] T5.1 service: contratar (transacción suscripción + pago, fecha_fin)
- [x] T5.2 controller + routes
- [x] T5.3 pruebas (feliz, mascota ajena, rollback)

## T6 · Citas (RF-06, RF-07, RF-08, RF-12 · CP-05..CP-08)
- [x] T6.1 service: programar (veterinario, solapamiento), listar por rol, estado
- [x] T6.2 tratamiento + calificación
- [x] T6.3 controller + routes
- [x] T6.4 pruebas (programar, veterinario, solapamiento, tratamiento, calificación, rol)

## T7 · Verificación y entrega
- [x] T7.1 correr migración + seed + suite completa en PostgreSQL
- [x] T7.2 README (instalación, despliegue, uso, trazabilidad)
- [x] T7.3 git init + commits; empaquetar; pasos GitHub

## T8 · Reconciliación de documentación (2026-12-10)
- [x] T8.1 spec de recuperación de contraseña en `features/01-auth.md` y `api-contract.md`
- [x] T8.2 tabla completa de códigos de error en `api-contract.md` (incluye 429)
- [x] T8.3 PASSWORD_RESET documentada como tabla técnica en `data-model.md`
- [x] T8.4 constitución: dependencias reales, 429, reglas de seguridad, registro de enmiendas
- [x] T8.5 README: conteo de pruebas, endpoints, estructura y seguridad

## T9 · Rol Personal (RF-07, RF-08 · CP-06, CP-08)
- [x] T9.1 spec `features/06-personal.md`
- [x] T9.2 migración `003_personal_usuario.sql` (rol Personal + `personal.id_usuario`)
- [x] T9.3 seed: cuentas de Carlos (vet) y Diana (estilista) enlazadas
- [x] T9.4 citas: agenda propia, transiciones y tratamiento solo en citas asignadas
- [x] T9.5 pruebas `tests/personal.test.js` (login, agenda, CP-06, CP-08, 403)
- [x] T9.6 gestión de personal por el Administrador (resuelto en T10.4)

## T10 · Soporte a la app web (spec 07)
- [x] T10.1 spec `features/07-soporte-frontend.md`
- [x] T10.2 `GET /citas/disponibilidad` con asignación por carga; fechas pasadas → 422
- [x] T10.3 lectura enriquecida de citas y filtro `id_mascota`; contacto solo para Personal/Admin
- [x] T10.4 módulo `personal` (listar, crear con cuenta, editar con sincronía de estado) — cierra T9.6
- [x] T10.5 catálogo `?todos=true` (Admin) y `PATCH /auth/me`
- [x] T10.6 pruebas `tests/soporte.test.js`

## T11 · Planes anuales desde el panel (spec 03)
- [x] T11.1 spec `features/03-catalogo.md`: anual = base × `floor(365/vigencia)`, plan con compras congelado, concurrencia
- [x] T11.2 `POST /planes` con `periodo: "Anual"`; `periodos_anuales` en `GET /planes`; vigencia del anual fija
- [x] T11.3 `PATCH /planes/:id`: 409 `PLAN_CON_COMPRAS` solo si el contenido cambia de verdad; transacción con `FOR UPDATE`
- [x] T11.4 pruebas `tests/planes_anuales_panel.test.js` (incluye las dos carreras) y `e2e/catalogo.spec.ts`

## T12 · Roles conectados (QA PR C)
- [x] T12.1 migración 018 (`cita.no_puede_motivo/no_puede_en`) y `personal/asignable.js` (P2‑7)
- [x] T12.2 avisos de cita confirmada y visita terminada; el comprobante dice «programada» (P2‑1, P2‑2)
- [x] T12.3 `POST /citas/:id/no-puedo` y su aviso a la administración (P2‑3)
- [x] T12.4 `GET /mascotas/buscar`, `GET /citas/:id/profesionales`, `PATCH /citas/:id/profesional` (P2‑4)
- [x] T12.5 panel del administrador: cliente en la lista, detalle completo, «Nueva cita», «Cambiar profesional» (P2‑4, P2‑5)
- [x] T12.6 pruebas `tests/roles_conectados.test.js` (incluye las dos carreras) y `e2e/roles-conectados.spec.ts` (de punta a punta)

## T13 · Finanzas del administrador, PR 1: ingresos (RF-13)
- [x] T13.1 spec `features/10-finanzas.md` y RF-13
- [x] T13.2 migración 019 (`pago.es_prueba`, índices) y `env.pagos.modoPrueba`; los dos `INSERT INTO pago` escriben la marca
- [x] T13.3 módulo `finanzas`: `/resumen`, `/movimientos`, `/movimientos.csv`, `/planes` (reutiliza `estadoEfectivo` y la regla de consumo de `suscripciones/uso.js`)
- [x] T13.4 web: «Finanzas» (Resumen · Movimientos · Planes vendidos), gráfico SVG propio con tabla equivalente, descarga CSV y cifra «Ingresos de hoy» en el Panel
- [x] T13.5 pruebas `tests/finanzas.test.js` (19, incluida la migración en un esquema temporal) y `e2e/finanzas.spec.ts`

## T14 · Finanzas del administrador, PR 2: profesionales (RF-13)
- [x] T14.1 spec (sección «Profesionales» de `features/10-finanzas.md`)
- [x] T14.2 migración 020 (`porcentaje_pago`, `suscripcion_valor`, `liquidacion`, `produccion`, RLS) y `produccion.js` (`registrarProduccion`, `congelarValorDePlan`, `completarMontos`, `rellenar`)
- [x] T14.3 captura en `crearCheckout`, `cambiarEstado` y `corregirNoAtendida` (misma transacción)
- [x] T14.4 `/finanzas/profesionales`, `/profesionales/:id`, `/liquidaciones`; `producido` y `por_prestar` en el resumen; `porcentaje_pago` en `PATCH /personal/:id`
- [x] T14.5 web: pestaña «Profesionales» (tabla, detalle, «Registrar pago», alertas) y campo «Porcentaje de pago» en Personal
- [x] T14.6 pruebas `tests/finanzas_profesionales.test.js` y `e2e/finanzas-profesionales.spec.ts`; script `npm run finanzas:rellenar`

## T15 · Salud y pulido (QA PR D)
- [x] T15.1 vacuna vencida en el Inicio del cliente: `GET /mascotas/vacunas-pendientes` y tarjeta con «Agendar vacunación» (abre Agendar con mascota y servicio elegidos, `?servicio=`) — P2‑8
- [x] T15.2 la vacuna se elige de una lista (las ya aplicadas primero; `lib/vacunas.ts`) en vez de texto libre — P2‑9
- [x] T15.3 detalles: activación inicia sesión sola (P3‑1), icono del bloque vacío en tema oscuro (P3‑2), cliente nuevo guiado a «Registra tu primera mascota» (P3‑3), precio sin «desde» e «Incluido en tu plan» en Agendar (P3‑4), `cargo_requerido` en el catálogo (P3‑7), sin «Efectivo» y autorización de mascotas solo para clientes en el perfil (P3‑8)
- [x] T15.4 `GET /citas/historial` y pantalla «Historial» del profesional (P3‑9)
- [x] T15.5 pruebas `tests/salud_pulido.test.js` (9) y `e2e/salud-pulido.spec.ts` (5); activación en `registro.spec.ts` y `profesional.spec.ts`
- Verificado y **sin cambios**: P3‑5 (antelación mínima configurable, PR B) y P3‑6 (el reprogramar abre en la fecha de la cita).

## T16 · «Necesito ayuda» (PR #30)
- [x] T16.1 spec `features/11-ayuda.md` y propuesta de política para el abogado (`docs/legal/PROPUESTA_POLITICA_AYUDA.md`)
- [x] T16.2 migración 021 (`soporte_solicitud`, `soporte_mensaje`, RLS; `id_usuario` con `ON DELETE RESTRICT`)
- [x] T16.3 módulo `ayuda` (rutas, servicio, esquemas), plazos de «datos personales» con días hábiles y festivos de Colombia, topes por persona y por IP
- [x] T16.4 correos: confirmación a la persona, aviso al buzón de soporte y respuesta (los de «datos personales» llevan solo número, tipo, plazo y enlace)
- [x] T16.5 mantenimiento dentro de `POST /internal/recordatorios` y `npm run ayuda:mantenimiento`: cierre de las respondidas sin contestar y retención **apagada** sin variables (modo simulacro que no modifica nada)
- [x] T16.6 web: `/cliente/ayuda`, `/personal/ayuda` y la bandeja `/admin/ayuda` con la tarjeta del Panel
- [x] T16.7 pruebas `tests/ayuda*.test.js`, `tests/dias_habiles.test.js` y `e2e/ayuda.spec.ts`

> Nota: T0–T7 reflejan el cierre del primer incremento; T8–T9, la iteración siguiente; T10 en adelante, un PR cada uno (ver `PROGRESO.md`).
