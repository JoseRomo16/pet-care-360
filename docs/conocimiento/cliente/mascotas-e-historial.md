---
id: cliente-mascotas-historial
titulo: ¿Cómo registro a mi mascota y veo su historial de salud y vacunas?
audiencia: [cliente]
visibilidad: publica
temas: [mascota, registrar mascota, historial, fórmula, exámenes, vacunas, vacuna anterior, medicamentos, alergias, enfermedades, vacuna vencida, peso, tratamientos, autorización de salud, dar de baja]
errores: [CONSENTIMIENTO_REQUERIDO]
fuentes:
  - apps/api/specs/features/02-mascotas.md
  - apps/api/specs/features/14-formula-medica.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/web/src/pages/cliente/Mascotas.tsx
  - apps/web/src/pages/cliente/Salud.tsx
  - apps/web/src/pages/cliente/Inicio.tsx
  - apps/web/src/components/Consentimientos.tsx
revisado: 2026-12-31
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

## ¿Cómo agrego vacunas o medicamentos de antes de usar PetCare?
Al registrar tu mascota, la app te ofrece agregarlos; puedes omitir ese paso y hacerlo después desde su ficha:

- **Vacunas:** en la pestaña «Vacunas», toca «Agregar vacuna anterior». Si no recuerdas el día, elige solo el mes y el año, o que no lo recuerdas.
- **Medicamentos:** en «Medicamentos», toca «Agregar medicamento que ya toma». Escribe la cantidad y la frecuencia tal como te las indicaron.
- **Alergias y enfermedades:** en «Resumen», toca «Agregar alergia o enfermedad».

Lo que agregas aparece como «Informado por ti». Puedes corregirlo o retirarlo con «Corregir» y «Retirar». La app no calcula dosis ni reemplaza a tu veterinario.

## ¿Qué significa que una vacuna esté «Verificada»?
Que un veterinario de PetCare revisó los datos, por ejemplo con el carné, y dejó su nombre y la fecha. Desde ese momento ya no puedes cambiarla ni retirarla. Si hay un error, escríbenos desde «Necesito ayuda».

## ¿Cómo doy de baja a una mascota?
En la ficha de tu mascota, en la pestaña «Resumen», baja hasta el final, abre «Más opciones», toca «Dar de baja a» seguido de su nombre y confirma con «Dar de baja». La mascota deja de aparecer para programar citas, pero su historial se conserva. Si te arrepientes antes de confirmar, toca «Conservar».

## ¿Dónde veo el historial de salud de mi mascota?
Entra a «Mascotas» y abre la ficha de tu mascota. Tiene cuatro pestañas: «Resumen», «Vacunas», «Medicamentos» e «Historial». «Resumen» empieza por la próxima vacuna o control y las próximas visitas. Ahí encuentras:

- **Vacunas:** cada vacuna con la fecha en que se aplicó, la del refuerzo y quién la informó o la aplicó.
- **Medicamentos:** lo que toma ahora y, aparte, lo que ya terminó.
- **Peso:** el último peso registrado y cómo ha cambiado; lo anota el profesional en cada visita.
- **Tratamientos y servicios:** lo que se le hizo en cada visita, con los medicamentos, las observaciones y el próximo control cuando el profesional los anotó.

Los tratamientos los registra el profesional después de cada visita realizada. Si una visita todavía no aparece, es porque aún no se ha realizado o el profesional no ha cargado el tratamiento.

## ¿Qué significa «Vacuna vencida», «Por vencer» y «Al día»?
Cada vacuna del historial tiene un estado según la fecha de su próximo refuerzo:

- **Al día:** el refuerzo está a más de 30 días.
- **Por vencer:** el refuerzo llega en los próximos 30 días.
- **Vencida:** la fecha del refuerzo ya pasó.
- **Sin refuerzo:** no hay una fecha para el próximo refuerzo.
- **Sin fecha:** no se sabe cuándo se aplicó, así que la app no dice que está al día.

Cuando una vacuna está vencida, el inicio de la app muestra un aviso con el nombre de tu mascota y el botón «Programar vacunación», que abre «Programar cita» con la mascota y la vacunación ya elegidas. Cuando el profesional vuelve a aplicar la misma vacuna, la anterior deja de figurar como vencida.

## ¿Me avisan cuando se acerca un control o una vacuna?
Sí, por correo, cuando se acerca el próximo control de tu mascota. Puedes apagar estos avisos en «Perfil», en «Avisos por correo», con la opción «Controles y vacunas». Estos avisos llegan por correo.

## ¿Quién puede ver el historial de mi mascota?
Lo ves tú, la administración y el veterinario que confirmó una visita con tu mascota, hasta 30 días después de esa visita. Quien va por estética solo ve las alergias y enfermedades, para cuidarla bien. Otro cliente no puede verlo.

## ¿Dónde veo la fórmula que me dio el veterinario?
En la visita (en «Citas», ábrela) o en la ficha de tu mascota, pestaña «Historial», en «Fórmulas». Toca «Descargar PDF». Los medicamentos aparecen también en «Medicamentos», con sus etapas; no se pueden editar. Si el veterinario la anula, la descarga dice «ANULADA» con la fecha y el motivo, y deja de aparecer en lo que toma ahora. Los exámenes que pidió quedan en «Exámenes solicitados».
