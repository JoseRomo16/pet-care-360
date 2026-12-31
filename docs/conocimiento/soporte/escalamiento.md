---
id: soporte-escalamiento
titulo: ¿Qué resuelve cada nivel y cuándo paso el caso al siguiente?
audiencia: [soporte, administrador, tecnico]
visibilidad: interna
temas: [escalamiento, niveles, responsabilidades, tono]
errores: []
fuentes:
  - apps/api/specs/features/11-ayuda.md
  - apps/api/specs/features/09-notificaciones.md
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué niveles de atención hay?
La app no tiene un rol «soporte»: las solicitudes se atienden desde la cuenta de administración. Los niveles describen **quién decide**, aunque hoy sea la misma persona.

| Nivel | Resuelve | Pasa al siguiente cuando |
|---|---|---|
| **1. Primera respuesta** | Cómo usar la app, explicar mensajes de error, reenviar activaciones | Hay dinero, una excepción, datos personales, una visita de hoy o un profesional que falta |
| **2. Administración** | Cambiar profesional, cancelar, registrar «No atendida», excepciones, ampliar un plan, devoluciones, pagos a profesionales | Algo falla en el sistema, un correo no sale, un pago no se confirma o hay que tocar la configuración |
| **3. Propietario y soporte técnico** | Variables del servidor, base de datos, migraciones, cuentas de proveedores, decisiones del negocio y legales | — |

## ¿Qué casos se escalan de inmediato?
1. Una visita de hoy sin profesional, o el profesional no llegó.
2. Dinero cobrado sin cita ni devolución, o un cobro que parece doble.
3. Una consulta o reclamo de datos personales (tiene plazo legal).
4. Sospecha de que alguien entró a una cuenta ajena.
5. Varias personas con la misma falla al mismo tiempo.

## ¿Qué no se resuelve nunca por chat o correo?
- Datos de otra persona.
- Diagnóstico, tratamiento o dosis de una mascota.
- Promesas de devolución o excepciones fuera de las reglas.
- Interpretaciones legales: los [Términos](../../../apps/web/src/pages/legal) están en revisión por un abogado.

## ¿Cómo respondo?
- En español, de «tú», frases cortas y sin prometer plazos que el sistema no garantice.
- No pedir por escrito contraseñas, códigos ni números completos de tarjeta.
- Pedir solo lo necesario para encontrar el caso: la referencia del pago, o la fecha y hora de la cita.
- En «Mis datos personales», el correo solo avisa: la respuesta se lee dentro de la app.

## ¿Cuál es el horario de atención y el tiempo de respuesta?
POR COMPLETAR: horario de atención y tiempo de respuesta comprometido para las solicitudes generales. Los plazos de las de datos personales están en [`11-ayuda.md`](../../../apps/api/specs/features/11-ayuda.md).
