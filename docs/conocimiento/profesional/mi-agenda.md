---
id: profesional-mi-agenda
titulo: ¿Cómo empiezo y veo mis visitas?
audiencia: [profesional]
visibilidad: publica
temas: [activación, agenda, confirmar, historial, ayuda]
errores: [CUENTA_NO_ACTIVADA, TOKEN_INVALIDO]
fuentes:
  - apps/api/specs/features/06-personal.md
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/11-ayuda.md
  - apps/web/src/pages/personal/Agenda.tsx
revisado: 2026-12-30
---

## ¿Cómo activo mi cuenta?
La administración crea tu ficha y te llega un correo de activación. Abre el enlace y elige tu contraseña. El enlace vence en 24 horas. Mientras no actives la cuenta no se te asignan visitas.

## ¿Qué hago si el enlace venció?
Pide a la administración que te reenvíe la activación. Si ya tenías la cuenta activa y olvidaste la contraseña, usa la recuperación desde la pantalla de acceso.

## ¿Cómo veo mis visitas?
En **Agenda** ves la ruta del día, una tira de días (ayer y los próximos 14), las visitas **Por confirmar** y las confirmadas próximas. Cada visita muestra hora, servicio, mascota y lugar. **Cómo llegar** abre el mapa en otra pestaña.

## ¿Cómo confirmo una visita?
Abre la visita y pulsa **Confirmar visita** (o **Confirmar** en la siguiente visita de la agenda). Al confirmar, el cliente recibe un aviso. Si la administración o el cliente cambian el horario, la visita vuelve a quedar por confirmar.

## ¿Qué veo de la mascota antes de llegar?
En la visita ves las condiciones médicas registradas, las indicaciones, la dirección y el nombre y teléfono del cliente (con el botón **Llamar**). Úsalos solo para atender esa visita.

Si eres **veterinario**, al **confirmar** la visita se abre además su historia: medicamentos actuales, vacunas, peso y atenciones anteriores. La ves hasta 30 días después de la visita. Si tu cargo es otro, ves las alergias y enfermedades.

## ¿Cómo verifico una vacuna que informó el propietario?
En la visita, en **Antes de atender**, busca **Vacunas por verificar**. Compara los datos con el carné, pulsa **Verificar** y confirma con **Sí, verificar**. Quedan tu nombre y la fecha, y el propietario ya no puede cambiarla. Si los datos no coinciden, no la verifiques: pídele que la corrija en su app.

## ¿Dónde veo las visitas que ya hice?
En **Historial** ves tus visitas realizadas y no atendidas, con la calificación y el comentario del cliente cuando los deja.

## ¿Cómo escribo a la administración?
Entra a **Ayuda** (en el celular, abre el menú de tu cuenta y elige **Mis solicitudes**; en el computador está en el menú lateral) y pulsa **Necesito ayuda** o **Nueva solicitud**. La respuesta llega en la app y por correo.

## ¿Cómo se calcula mi pago?
La app registra lo que produce cada visita y la administración anota los pagos que te hace; la app no mueve dinero. POR COMPLETAR: condiciones de pago que defina la administración.
