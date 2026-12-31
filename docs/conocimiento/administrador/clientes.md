---
id: administrador-clientes
titulo: ¿Cómo busco a un cliente y veo su información?
audiencia: [administrador]
visibilidad: interna
temas: [clientes, buscar, ficha, contacto, reclamo, mascotas, pagos, plan]
errores: []
fuentes:
  - apps/api/specs/features/13-clientes-admin.md
  - apps/api/src/modules/clientes/clientes.service.js
  - apps/web/src/pages/admin/Clientes.tsx
  - apps/web/src/pages/admin/ClienteDetalle.tsx
revisado: 2026-12-31
---

## ¿Dónde está la sección Clientes?
En el computador, **Clientes** está en el menú de la izquierda. En el celular, toca tu foto o tus iniciales arriba a la derecha y elige **Clientes**; también hay un botón **Clientes** en el Panel. Desde ese mismo menú se llega a **Devoluciones** y a **Solicitudes de ayuda**.

## ¿Cómo busco a un cliente?
1. Abre **Clientes** y escribe en **Buscar** su nombre, correo, documento, celular o el nombre de una de sus mascotas. No importan las tildes ni las mayúsculas.
2. Si hay muchos resultados, usa los filtros **Cuenta** (activa, sin activar o inactiva) y **Plan** (con plan vigente).
3. Toca a la persona para abrir su ficha. **Volver a clientes** conserva tu búsqueda.

En la lista el documento sale incompleto a propósito; completo está solo en la ficha.

## ¿Qué muestra la ficha de un cliente?
Si hay algo pendiente, la ficha del cliente empieza por **Por resolver con esta persona**: solicitudes de ayuda sin responder y devoluciones por hacer. Después están sus datos de contacto, sus mascotas, sus próximas y últimas citas, sus pagos, sus devoluciones, sus planes con los usos que le quedan y sus solicitudes de ayuda. Toca una cita, una devolución o una solicitud para abrirla.

## ¿Qué significa «Sin activar» en una cuenta?
La persona se registró, pero no ha confirmado su correo con el enlace que le llegó: todavía no puede iniciar sesión.

## ¿Por qué no veo un pago o un plan del cliente?
La ficha del cliente solo muestra los pagos, devoluciones y planes del modo de pago activo (de prueba o real), igual que Finanzas. Si estás viendo pagos de prueba, la ficha lo avisa. Además, muestra los más recientes y dice cuántos hay en total.

## ¿Cómo agendo una visita desde la ficha de un cliente?
En **Mascotas**, pulsa **Agendar** junto a la mascota: se abre **Nueva cita** con ella ya elegida. No genera cobro. El botón no aparece si la mascota no está activa o si la cuenta está inactiva.

## ¿Puedo ver el historial médico, editar o suspender a un cliente desde su ficha?
No. La ficha del cliente es solo de consulta y no muestra tratamientos, medicamentos ni condiciones médicas. Cada vez que alguien de la administración abre una ficha queda un registro de seguridad: ábrela solo cuando lo necesites para atender a esa persona.
