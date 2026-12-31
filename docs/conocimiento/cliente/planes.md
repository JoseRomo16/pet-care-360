---
id: cliente-planes
titulo: ¿Cómo funcionan los planes y cómo veo cuántos usos me quedan?
audiencia: [cliente]
visibilidad: publica
temas: [plan, planes de bienestar, plan anual, usos, vigencia, comprar plan, cambiar de plan, plan agotado, plan vencido, historial de pagos]
errores: [PLAN_YA_ACTIVO, PLAN_VENCIDO, PLAN_SIN_USOS, SERVICIO_FUERA_DEL_PLAN, PLAN_FUERA_DE_VIGENCIA, CIUDAD_SIN_COBERTURA]
fuentes:
  - apps/api/specs/features/04-suscripciones.md
  - apps/api/specs/features/03-catalogo.md
  - apps/web/src/pages/cliente/Planes.tsx
  - apps/web/src/components/FormaDePago.tsx
  - apps/web/src/pages/legal/Terminos.tsx
revisado: 2026-12-28
---

## ¿Qué es un plan?
Un plan es un conjunto de servicios con una cantidad de usos por un periodo, que contratas para una de tus mascotas. Con un plan pagas menos por cada servicio que si pagas cada atención por separado; también puedes pagar cada atención por separado cuando lo prefieras. Cada plan es para una mascota: si tienes varias, contratas el plan para cada una.

## ¿Dónde veo los planes, lo que incluyen y su precio?
Entra a «Planes». En «Elige un plan» ves cada plan con su precio, lo que incluye y cuánto ahorras frente a pagar los servicios por separado. Los precios y el contenido de los planes cambian, por eso esta guía no los repite: la fuente es siempre la pantalla «Planes».

## ¿Qué es un plan anual?
Es un plan con vigencia de un año. Según el catálogo de planes, los anuales se pagan una sola vez: no hay cobros recurrentes ni renovación automática. En «Planes», cada plan muestra su duración («por N días») junto al precio, y lo que incluye y su precio están en esa misma pantalla.

## ¿Cómo contrato un plan?
1. Entra a «Planes» y toca «Elegir» seguido del nombre del plan que quieras.
2. En «¿Para qué mascota?», elige tu mascota. Si aún no tienes ninguna, la app te lleva a «Registrar mascota».
3. En «Medio de pago», elige cómo vas a pagar.
4. Toca «Pagar» seguido del valor. La app te lleva a la página segura de la pasarela de pagos; PetCare 360° no guarda los datos de tu tarjeta.
5. Cuando la pasarela confirma el pago, tu plan queda activo.

Para contratar un plan, la ciudad de tu perfil debe estar entre las ciudades donde atendemos. Si el pago queda pendiente o lo rechazan, el plan no se activa: ver el artículo sobre cómo agendar y pagar.

## ¿Cómo veo cuántos usos me quedan y hasta cuándo vale mi plan?
En «Planes», en «Tus planes», cada plan muestra su estado, hasta cuándo vale («Vence el … · quedan N días») y, por cada servicio incluido, cuántos usos llevas y cuántos te quedan («Quedan N» o «Sin usos»).

## ¿Qué significan «Vigente», «Agotado» y «Vencido»?
- **Vigente:** el plan está activo y aún no vence.
- **Agotado:** ya usaste todos los servicios incluidos.
- **Vencido:** pasó la fecha hasta la que valía el plan.

Con un plan agotado o vencido ya no puedes agendar con él; la app muestra el motivo y te ofrece comprarlo otra vez («Comprar … otra vez»), elegir otro plan o pagar una atención por separado.

## ¿Cómo agendo una cita con mi plan?
En «Planes», toca «Programar con mi plan», o programa la cita desde «Citas» y, en el último paso, elige «Usar mi plan» (la app indica «Sin costo adicional» y cuántos usos te quedan). El plan solo sirve para los servicios que incluye, mientras tenga usos y si la fecha de la cita no pasa de la fecha en que vence. Cada cita programada con el plan gasta un uso.

## ¿Qué pasa con el uso del plan si cancelo o reprogramo?
Si cancelas a tiempo, el uso vuelve a tu plan mientras siga vigente. Si reprogramas, conservas el uso para el nuevo horario. Si nadie recibe al profesional y la visita queda como «No atendida» por ausencia del cliente, el uso se descuenta. Los detalles están en el artículo de cancelar y reprogramar.

## ¿Qué pasa si ya tengo un plan y quiero contratar otro?
Si tu mascota ya tiene **el mismo plan** y aún le quedan usos, la app no deja comprarlo otra vez. Si quieres un plan **distinto**, toca «Cambiar a este plan»: la app te avisa («Vas a cambiar de plan») que tu plan actual se cierra y sus usos restantes dejan de estar disponibles, sin devolver dinero, y te pide confirmarlo marcando «Entiendo que mi plan actual se cierra y pierdo sus usos restantes.». Después toca «Cambiar de plan y pagar». Tu plan actual solo se cierra cuando se aprueba el pago del nuevo.

## ¿Puedo retractarme, renovar o pedir la devolución del dinero de un plan?
Esta guía no define esas condiciones: las reglas de pagos, planes, retracto y reversión del pago están en los Términos y Condiciones. Si necesitas ayuda con un plan que compraste, escríbenos desde «Necesito ayuda» en la categoría «Pagos»; una persona de la administración revisa tu caso. El asistente no decide devoluciones de dinero.

## ¿Dónde veo mis pagos de planes?
En «Planes», en «Historial de pagos», con su valor, su fecha, su referencia y su estado. Tócalo para ver el detalle.
