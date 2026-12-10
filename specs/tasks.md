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

> Nota: las marcas reflejan el estado al cierre del primer incremento.
