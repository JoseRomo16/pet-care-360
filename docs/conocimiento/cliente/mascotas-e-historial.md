---
id: cliente-mascotas-historial
titulo: ¿Cómo registro a mi mascota y veo su historial de salud y vacunas?
audiencia: [cliente]
visibilidad: publica
temas: [mascota, registrar mascota, historial, vacunas, vacuna vencida, peso, tratamientos, autorización de salud, dar de baja]
errores: [CONSENTIMIENTO_REQUERIDO]
fuentes:
  - apps/api/specs/features/02-mascotas.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/web/src/pages/cliente/Mascotas.tsx
  - apps/web/src/pages/cliente/Salud.tsx
  - apps/web/src/pages/cliente/Inicio.tsx
  - apps/web/src/components/Consentimientos.tsx
revisado: 2026-12-28
---

## ¿Cómo registro a mi mascota?
1. Entra a «Mascotas» y toca «Registrar mascota». Si aún no tienes ninguna, también aparece en el inicio como «Registra tu primera mascota».
2. Llena el nombre, la especie (perro, gato u otra) y el sexo. Los demás datos ayudan al profesional: color, fecha de nacimiento, peso (kg), si está esterilizada y sus condiciones médicas (alergias, enfermedades o cuidados especiales).
3. Si es tu primera mascota, marca la casilla que autoriza el tratamiento de los datos de salud de tu mascota y de la dirección de la visita.
4. Toca «Registrar mascota».

Necesitas registrar al menos una mascota antes de programar una cita.

## ¿Por qué me piden una autorización para los datos de mi mascota?
Los profesionales necesitan ver el historial clínico, los tratamientos, el peso y la dirección de la visita para atender a tu mascota. Por eso la autorización se pide cuando registras la primera mascota (no al crear la cuenta). Puedes retirarla cuando quieras desde «Perfil», en «Mis autorizaciones»; si la retiras, no podrás registrar mascotas nuevas ni programar citas para ellas. Cómo retirarla y qué pasa con los datos ya guardados: ver el artículo sobre datos personales.

## ¿Cómo cambio los datos de mi mascota?
Entra a «Mascotas», abre la ficha de tu mascota y toca «Editar». Cambia lo que necesites y toca «Guardar cambios».

## ¿Cómo doy de baja a una mascota?
En la ficha de tu mascota toca «Dar de baja a» seguido de su nombre y confirma con «Dar de baja». La mascota deja de aparecer para programar citas, pero su historial se conserva. Si te arrepientes antes de confirmar, toca «Conservar».

## ¿Dónde veo el historial de salud de mi mascota?
Entra a «Mascotas» y abre la ficha de tu mascota. Ahí encuentras:

- **Vacunas:** cada vacuna con la fecha en que se aplicó y la fecha del refuerzo.
- **Peso:** el último peso registrado y cómo ha cambiado; lo anota el profesional en cada visita.
- **Tratamientos y servicios:** lo que se le hizo en cada visita, con los medicamentos, las observaciones y el próximo control cuando el profesional los anotó.

Lo registra el profesional después de cada visita realizada. Si una visita todavía no aparece, es porque aún no se ha realizado o el profesional no ha cargado el tratamiento.

## ¿Qué significa «Vacuna vencida», «Por vencer» y «Al día»?
Cada vacuna del historial tiene un estado según la fecha de su próximo refuerzo:

- **Al día:** el refuerzo está a más de 30 días.
- **Por vencer:** el refuerzo llega en los próximos 30 días.
- **Vencida:** la fecha del refuerzo ya pasó.
- **Sin refuerzo:** el profesional no programó un próximo refuerzo.

Cuando una vacuna está vencida, el inicio de la app muestra un aviso con el nombre de tu mascota y el botón «Programar vacunación», que abre «Programar cita» con la mascota y la vacunación ya elegidas. Cuando el profesional vuelve a aplicar la misma vacuna, la anterior deja de figurar como vencida.

## ¿Me avisan cuando se acerca un control o una vacuna?
Sí, por correo, cuando se acerca el próximo control de tu mascota. Puedes apagar estos avisos en «Perfil», en «Avisos por correo», con la opción «Controles y vacunas». Estos avisos llegan por correo.

## ¿Quién puede ver el historial de mi mascota?
Lo ves tú, la administración y los profesionales que han atendido o tienen una cita con tu mascota. Otro cliente no puede verlo.
