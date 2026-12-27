# Progreso: plan de QA y Finanzas

Orden acordado: QA PR A → QA PR B → Finanzas PR 1 → QA PR C → Finanzas PR 2 → QA PR D.
Reglas: un PR a la vez, cada uno en su rama desde `main` actualizado; se muestran los archivos a cambiar y se espera aprobación antes de escribir código; al terminar se corren todas las pruebas contra una base local, se abre el PR sin integrarlo y se detiene hasta que el propietario confirme la integración del anterior.

| # | PR | Rama | Estado |
|---|----|------|--------|
| 0 | Documentos del plan (`INFORME_QA_PETCARE.md`, `PLAN_FINANZAS.md`, este archivo) | `docs/plan-qa-y-finanzas` | PR abierto, a la espera de integración |
| 1 | QA PR A: visita segura, inasistencias y cancelaciones | `fix/visita-segura` | PR #19 abierto (CI en verde), a la espera de pruebas del propietario e integración. Política de inasistencia **activa por defecto**; incluye página `/ayuda` |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado | `feat/pasto-y-reservas` | Pendiente |
| 3 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | Pendiente |
| 4 | QA PR C: roles conectados | `feat/roles-conectados` | Pendiente |
| 5 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | Pendiente |
| 6 | QA PR D: salud y pulido | `feat/salud-y-pulido` | Pendiente |

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos nuevos (v2026-12-27: cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; falta la revisión antes de abrir al público.
- Canal de ayuda real: `landing/contacto.ts` está vacío (`/ayuda` solo dice «Responde al correo de tu cita»); además `MAIL_FROM` por defecto es `no-responder@…`: definir a dónde llegan las respuestas.
- QA PR A: aplicar la migración 016 en Supabase y, tras integrar, los Términos pedirán reaceptación.
- Aplicar migraciones 011 a 015 (y las nuevas) en Supabase.
- Rama `feature/admin-finanzas-contrasena` (contraseña máx. 15): PR aparte, solo la parte de contraseña.
