# Progreso: plan de QA y Finanzas

Orden acordado: QA PR A → QA PR B → Finanzas PR 1 → QA PR C → Finanzas PR 2 → QA PR D.
Reglas: un PR a la vez, cada uno en su rama desde `main` actualizado; se muestran los archivos a cambiar y se espera aprobación antes de escribir código; al terminar se corren todas las pruebas contra una base local, se abre el PR sin integrarlo y se detiene hasta que el propietario confirme la integración del anterior.

| # | PR | Rama | Estado |
|---|----|------|--------|
| 0 | Documentos del plan (`INFORME_QA_PETCARE.md`, `PLAN_FINANZAS.md`, este archivo) | `docs/plan-qa-y-finanzas` | Integrado (#16) |
| 1 | QA PR A: visita segura, inasistencias y cancelaciones | `fix/visita-segura` | Integrado (#19). Política de inasistencia **activa por defecto**; incluye `/ayuda` y la ronda de QA (`docs/qa/RONDA_A.md`) |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado | `feat/pasto-y-reservas` | Decisiones aprobadas por el propietario (ver abajo); falta mostrar la lista de archivos y esperar su aprobación |
| 3 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | Pendiente |
| 4 | QA PR C: roles conectados | `feat/roles-conectados` | Pendiente |
| 5 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | Pendiente |
| 6 | QA PR D: salud y pulido | `feat/salud-y-pulido` | Pendiente |

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos nuevos (v2026-12-27: cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; falta la revisión antes de abrir al público.
- Canal de ayuda real: `landing/contacto.ts` está vacío (`/ayuda` solo dice «Responde al correo de tu cita»); además `MAIL_FROM` por defecto es `no-responder@…`: definir a dónde llegan las respuestas.
- QA PR A: aplicar la migración 016 en Supabase y, tras integrar, los Términos pedirán reaceptación.
- Migraciones: las 001 a 016 ya están aplicadas en Supabase. Las nuevas (017 del QA PR B) se aplican **antes** de integrar el PR, porque Render publica al integrar.
- Contraseña máxima de 15 caracteres: integrada (#17). Si se prefiere un tope de 20 a 32, es un cambio de una constante.
- Soporte: remitente y buzón configurados (#20; variables `MAIL_FROM`, `SOPORTE_CORREO`, `SOPORTE_NOMBRE`). Falta el formulario «Necesito ayuda» con su tabla de solicitudes y la pantalla de administrador.

## Decisiones del propietario (QA PR B y otros)
- **Datos legales:** correo de datos y de soporte `petcare360.soporte@gmail.com`; área de datos «Soporte PetCare 360»; jurisdicción Pasto, Nariño (sujeta a revisión del abogado); cobertura Pasto, Nariño; pasarela Wompi; correo Brevo. **POR COMPLETAR:** razón social, NIT, domicilio, teléfono o WhatsApp (en la portada, vacío), horario, RNBD. Dominio provisional `https://petcare-web-765h.onrender.com`, en un solo lugar para cambiarlo.
- **`LEGAL_COMPLETO`:** solo aviso con la lista de campos pendientes; no es bloqueo hasta que el propietario lo confirme.
- **Otra ciudad:** el aviso sale al agendar; la API rechaza reserva y pago. Selector de ciudad solo si hay más de una; la portada dice que se atiende en Pasto.
- **Mínimo de 2 h:** solo el administrador puede saltárselo. **Traslado de 30 min:** también lo respeta el administrador; las citas existentes no se mueven pero cuentan al calcular horarios nuevos.
- **Teléfono y documento:** celular de 10 dígitos que empieza por 3 (con o sin +57), guardado en un solo formato; CC de 6 a 10 dígitos; CE y PAS alfanuméricos de 5 a 20; **sin TI** (la app es solo para mayores, migración 011). Las cuentas con datos antiguos siguen entrando.
- **Reprogramar:** conserva el pago o el uso y no devuelve nada; los Términos decían «si cancelamos o reprograma… siempre se devuelve». Se corrige la frase y se lleva a la revisión legal.
- **Precio del Plan Integral:** $330.000 (migración 015); la tabla de `DEPLOYMENT.md` decía $240.000 y se corrigió.

## Estado real de producción (27 de diciembre de 2026)
- Supabase: migraciones 001 a 016 aplicadas y registradas; `db:migrate` no repite la 015.
- La 015 **no creó los planes anuales**: dependen de «Plan Básico» y «Plan Integral», que no existen en producción. Hoy solo existen «Plan Básico QA» ($90.000) y dos servicios de prueba (consulta veterinaria a domicilio, 45 min, $60.000; baño y peluquería a domicilio, 60 min, $45.000). El catálogo oficial está por crear (propuesta aparte).
- Render tiene desplegado el PR #20 con las variables de correo configuradas. Un correo real de recuperación llegó con el nombre y el «Responder a» correctos.
- La dirección visible del remitente es la del proveedor de correo (brevosend.com); usar la marca exige un dominio propio.
- Pendiente de probar por el propietario: inicio de sesión y aceptación de los Términos nuevos.
