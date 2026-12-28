# Propuesta de cambios a la Política de tratamiento de datos — «Necesito ayuda»

> **Estado: PROPUESTA para revisión del abogado. NO está publicada.** Este PR **no** modifica `apps/web/src/pages/legal/Privacidad.tsx`,
> **no** sube la versión de la Política (`VERSIONES_LEGALES` / `consentimientos/versiones.js` quedan igual) y por tanto no pide a nadie
> aceptarla de nuevo. Si el abogado la aprueba, se publica en un PR aparte, junto con los demás cambios legales pendientes.

## Qué hace la función (para quien revisa)
Un cliente o un profesional con sesión escribe una solicitud de ayuda desde la app; la administración la atiende en una bandeja y
responde ahí; cada respuesta también llega por correo. Lo que se guarda y por cuánto tiempo está en `apps/api/specs/features/11-ayuda.md`.

**Datos que guarda:** el asunto y los mensajes que la persona escribe, la categoría, la cita relacionada (si elige una), las fechas, y
—«Mis datos personales»— si es consulta o reclamo y su fecha límite. El nombre, el correo y el teléfono se **leen de la cuenta** (no
se copian). **No guarda** IP, dispositivo, ubicación ni archivos adjuntos. Quién puede verlo: la persona, y la administración.
**Copias fuera de la base de datos:** el correo que llega al buzón de soporte (Gmail) y el registro del proveedor de correo (Brevo).

## Redacción propuesta (por sección de la Política actual)

### 1. «Qué datos recolectamos» — agregar
> **Solicitudes de ayuda.** Si nos escribes desde «Necesito ayuda», guardamos tu mensaje, el asunto, la categoría que elegiste, la cita
> que relaciones (si eliges una), la fecha y el estado de la solicitud, y nuestras respuestas. Tu nombre y datos de contacto los tomamos de
> tu cuenta. No pidas ni escribas en estos mensajes contraseñas ni datos de tu tarjeta.

### 2. «Para qué usamos tus datos» (finalidades) — precisar el numeral 6
Hoy dice «Atender consultas, peticiones, quejas y reclamos…». Propuesta:
> 6. Atender tus consultas, peticiones, quejas y reclamos, **incluidas las que envíes desde «Necesito ayuda» o por correo, y responderlas por la app y por correo electrónico.**

### 3. «Tus derechos y cómo ejercerlos» — agregar un canal
Hoy el canal es el correo y el teléfono. Propuesta, antes de «Podemos pedirte verificar tu identidad»:
> También puedes presentar tu consulta o reclamo desde la app, en **Ayuda → «Necesito ayuda» → «Mis datos personales»**, eligiendo si es una
> **consulta** o un **reclamo**. Los plazos son los mismos que se indican abajo y empiezan a contar desde el día hábil siguiente al
> que lo recibimos. La respuesta la verás dentro de la app; por correo solo te avisamos que ya la tienes.

(Los plazos de 10 y 15 días hábiles, la ampliación, el «reclamo en trámite» y la excepción de supresión **no cambian**: la app calcula
la fecha límite con esos mismos 10 y 15 días hábiles y con los festivos de Colombia.)

### 4. «Cuánto tiempo conservamos tus datos» — agregar (los plazos son una propuesta)
> Las solicitudes de ayuda cerradas las conservamos **12 meses** después de cerrarlas; las consultas y reclamos sobre datos personales,
> **24 meses**, para poder demostrar que los atendimos. Después las eliminamos. Mientras una solicitud siga abierta no se elimina. Si una
> norma nos obliga a conservar algo por más tiempo, lo conservamos solo por ese tiempo.

**En el código esto está construido pero APAGADO:** la limpieza solo corre si se configuran `AYUDA_RETENCION_MESES` y
`AYUDA_RETENCION_DATOS_MESES` en Render, y tiene un modo simulacro que solo cuenta (`npm run ayuda:mantenimiento -- --simulacro`).
Sin esas variables **no se borra nada**. No se configuran hasta que el abogado fije los plazos.

### 5. «Con quién compartimos tus datos» — agregar (mención de Gmail)
> **Google (Gmail):** buzón de correo de soporte, donde recibimos los avisos de las solicitudes de ayuda y los correos que nos escribes
> directamente. Google trata esa información según su propia política de privacidad.

(Hoy la Política menciona a Google solo por «Continuar con Google». El proveedor de correo, Brevo, ya está cubierto por «Proveedor de
correo». Gmail como buzón es una transmisión/transferencia adicional hacia servidores fuera de Colombia: ver la pregunta 3.)

## Preguntas para el abogado
1. **Qué pasa con la constancia de un reclamo cuando alguien pide eliminar su cuenta.** La base está configurada con `ON DELETE RESTRICT`:
   **se niega a borrar un usuario que tenga solicitudes**, para no perder en silencio la constancia de una consulta o un reclamo
   (hoy ninguna parte de la app borra usuarios; las cuentas se desactivan). Alternativas: (a) dejarlo así y, si hay que suprimir una cuenta,
   **anonimizar** al usuario conservando la solicitud; (b) borrar la solicitud junto con la cuenta (`CASCADE`), perdiendo la constancia;
   (c) conservar solo una constancia mínima (número, fechas y tipo, sin texto). Recomendamos (a). ¿Cuál exige la ley y por cuánto tiempo?
2. **Plazos de conservación:** 12 meses (solicitudes generales) y 24 meses (consultas y reclamos de datos), contados desde el cierre. ¿Son
   adecuados o hay un mínimo legal?
3. **Gmail como buzón de soporte:** ¿requiere mencionarse como encargado del tratamiento y/o una cláusula de transferencia internacional
   específica (art. 26, Ley 1581)? ¿Basta con la redacción de la sección 5?
4. **Verificación de identidad** en las solicitudes de «Mis datos personales»: la persona ya inició sesión, ¿es suficiente para una consulta?
   ¿Y para un reclamo de supresión o revocatoria?
5. **Correo con el texto de la respuesta:** para las solicitudes generales el correo incluye el texto de la respuesta; para «Mis datos
   personales» solo el aviso y el enlace. ¿Conviene el mismo criterio en todas?
6. **¿Hay que volver a pedir aceptación de la Política** (subir `datos_personales`) por estos cambios, o basta con publicar el aviso?
7. Los tres correos de una solicitud de «datos personales» (confirmación a la persona, aviso al buzón de soporte y aviso de respuesta) llevan **solo
   número, tipo (consulta o reclamo), plazo y enlace**: ni el asunto, ni el texto del mensaje o de la respuesta, ni (en el de soporte) el nombre de la
   persona. ¿Es suficiente como minimización? (El «responder a» del aviso a soporte sigue siendo el correo de la persona.)
