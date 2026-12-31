---
id: administrador-catalogo-y-personal
titulo: ¿Cómo manejo el catálogo y el personal?
audiencia: [administrador]
visibilidad: interna
temas: [catálogo, planes, anual, servicios, personal, activación, desactivar]
errores: [CONFLICTO, PLAN_CON_COMPRAS, PLAN_BASE_INVALIDO, PLAN_ANUAL_DUPLICADO, PLAN_ANUAL_VIGENCIA_FIJA, SERVICIO_REPETIDO, CUENTA_YA_ACTIVA, CUENTA_PENDIENTE, CUENTA_INACTIVA, SIN_CUENTA]
fuentes:
  - apps/api/specs/features/03-catalogo.md
  - apps/api/specs/features/05-citas.md
  - apps/web/src/pages/admin/Catalogo.tsx
  - apps/web/src/pages/admin/PersonalAdmin.tsx
revisado: 2026-12-30
---

## ¿Cómo creo o edito un servicio o un plan?
En **Catálogo**, usa **Nuevo servicio** o **Nuevo plan**, o edita uno existente. Lo «Inactivo» deja de ofrecerse, sin borrar lo ya vendido. Un servicio que requiere veterinario lo atiende un médico veterinario (márcalo en «¿Requiere veterinario?»); si no lo requiere y su categoría es «Estética», lo atiende un estilista.

## ¿Cómo creo un plan anual?
Pulsa **Nuevo plan**, elige el tipo **Anual** y, en **Versión anual de**, el plan base: debe estar activo, incluir servicios, durar 182 días o menos y no tener ya un anual activo. La vigencia es de 365 días y los servicios se copian del base. Editar o desactivar el base no cambia el anual; con el base inactivo, el anual no se muestra en la portada.

## ¿Por qué no puedo cambiar los servicios de un plan?
Porque ya tiene compras. Puedes cambiar nombre, descripción, precio y estado, pero no lo que incluye. Desactívalo y crea otro con un nombre distinto.

## ¿Cómo creo un profesional con acceso a la app?
En **Personal**, pulsa **Nuevo profesional**, completa los datos, deja marcada la creación de su cuenta de acceso y marca que el profesional autorizó el tratamiento de sus datos personales. Le llega el correo de activación; tú nunca ves su contraseña.

## ¿Cómo reenvío la activación o restablezco la contraseña?
Abre su ficha: **Reenviar activación** si está pendiente, o **Enviar enlace para restablecer contraseña** si ya tiene acceso.

## ¿Cómo desactivo a un profesional?
Cambia su **Estado** a «Inactivo»: deja de recibir citas y no puede iniciar sesión. Revisa en **Citas** si tiene visitas pendientes y pásalas a otra persona.

## ¿Cómo defino su porcentaje de pago?
Edita la ficha y completa **Porcentaje de pago (%)**. Rige para las próximas visitas y completa las suyas que estaban sin monto. El valor lo decide el propietario.

## ¿Dónde veo las calificaciones?
En **Personal**, pulsa **Calificaciones**: promedio por profesional y comentarios.
