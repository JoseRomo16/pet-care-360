---
id: cliente-cuenta-acceso
titulo: ¿Cómo creo mi cuenta, la activo y entro a la app?
audiencia: [cliente]
visibilidad: publica
temas: [registro, crear cuenta, activar cuenta, correo de activación, contraseña, olvidé mi contraseña, Google, iniciar sesión]
errores: [CUENTA_NO_ACTIVADA, TOKEN_INVALIDO, CONSENTIMIENTO_REQUERIDO, DEMASIADAS_PETICIONES]
fuentes:
  - apps/api/specs/features/01-auth.md
  - apps/web/src/pages/auth/Registro.tsx
  - apps/web/src/pages/auth/CamposPropietario.tsx
  - apps/web/src/pages/auth/Activacion.tsx
  - apps/web/src/pages/auth/ReenviarActivacion.tsx
  - apps/web/src/pages/auth/Acceso.tsx
  - apps/web/src/pages/auth/Recuperar.tsx
  - apps/web/src/pages/auth/BotonGoogle.tsx
  - apps/web/src/components/AjustesPerfil.tsx
  - apps/web/src/components/Consentimientos.tsx
revisado: 2026-12-28
---

## ¿Cómo creo mi cuenta?
Para crear una cuenta de cliente en PetCare 360° sigues estos pasos:

1. Abre la app y, en la pantalla «Inicia sesión», toca «Crea tu cuenta».
2. Llena tus datos: nombres, apellidos, tipo de documento (Cédula (CC), Extranjería (CE) o Pasaporte), número de documento, celular, dirección, ciudad, correo electrónico y contraseña.
3. Marca las casillas obligatorias: aceptar los Términos y Condiciones, autorizar el tratamiento de tus datos personales y declarar que eres mayor de 18 años.
4. Toca «Crear cuenta».

La cuenta de cliente es solo para personas mayores de 18 años. Si no marcas las casillas obligatorias, la app no te deja continuar. La dirección que escribes es la de la visita por defecto: ahí llegará el profesional.

Los datos de salud de tu mascota **no** se autorizan al crear la cuenta: se te piden cuando registras tu primera mascota (ver el artículo sobre mascotas e historial).

## ¿Qué formato tienen el celular y el documento?
El celular debe ser un móvil colombiano de 10 dígitos que empieza por 3 (puedes escribirlo con espacios, guiones o con el prefijo +57). La cédula (CC) lleva solo números, de 6 a 10 dígitos; la cédula de extranjería y el pasaporte llevan letras y números. Si un dato no cumple el formato, la app lo marca en el campo y te dice qué corregir.

## ¿Cómo activo mi cuenta?
Después de tocar «Crear cuenta» la app muestra «Revisa tu correo»: te enviamos un enlace de activación a tu correo. Para activarla:

1. Abre el correo y toca el enlace. Vence en 24 horas y sirve una sola vez.
2. En la pantalla «Activa tu cuenta», escribe la contraseña con la que te registraste.
3. Toca «Activar mi cuenta».
4. Cuando veas «Tu cuenta está activa. Ya puedes iniciar sesión.», toca «Iniciar sesión».

Mientras la cuenta no esté activada no puedes entrar: la app te lo avisa al intentarlo.

## ¿Qué hago si no me llega el correo de activación?
1. Revisa el correo no deseado (spam).
2. Escribe tu correo y tu contraseña e intenta iniciar sesión: cuando la cuenta aún no está activada, la app te ofrece «Reenviar enlace de activación».
3. Usa siempre el enlace del correo **más reciente**: cada vez que pides uno nuevo, los anteriores dejan de servir.
4. Pide el reenvío con calma: hay un límite de envíos por minuto y por intentos seguidos, y si te pasas la app te pide esperar.

Si el enlace venció, o ya lo usaste, pide uno nuevo con el mismo botón. Si después de pedir otro enlace sigues sin recibirlo, escribe al correo de soporte que aparece en la página «Ayuda» de la app (no tienes que haber iniciado sesión para verla). Los correos automáticos de la app no se responden.

## ¿Cómo entro con Google?
En las pantallas de iniciar sesión y de crear cuenta aparece el botón «Continuar con Google». Si tu correo de Google ya tiene cuenta en PetCare 360°, entras directo. Si no, la app te pide «Completa tus datos» (documento, celular, dirección, ciudad y las autorizaciones); al terminar, tocas «Crear cuenta».

Si el botón no aparece, o la app dice que no pudo cargar el acceso con Google, entra con tu correo y contraseña. Las cuentas creadas con Google no tienen contraseña; si quieres una, usa «¿Olvidaste tu contraseña?» (ver más abajo) o, ya dentro, el apartado «Seguridad» de tu perfil.

## ¿Qué contraseña me piden?
La contraseña debe tener entre 8 y 15 caracteres, con al menos una letra y un número. La pantalla te muestra en vivo qué requisito falta mientras la escribes.

## ¿Qué hago si olvidé mi contraseña?
1. En la pantalla «Inicia sesión», toca «¿Olvidaste tu contraseña?».
2. Escribe el correo de tu cuenta y toca «Enviar enlace».
3. Abre el correo y toca el enlace: vence en 30 minutos y sirve una sola vez.
4. En «Crea una nueva contraseña», escribe «Nueva contraseña» y «Confirma la contraseña», y toca «Guardar contraseña».
5. Cuando veas «Contraseña actualizada. Ya puedes iniciar sesión.», toca «Iniciar sesión».

Por seguridad, la app responde lo mismo exista o no el correo («Si el correo está registrado, te enviamos un enlace…»): no te dice si una cuenta existe. Si el enlace venció o ya se usó, pide otro. Al cambiar la contraseña, las sesiones que tenías abiertas dejan de servir.

## ¿Cómo cambio mi contraseña si ya la recuerdo?
Entra a «Perfil», busca el apartado «Seguridad», escribe «Contraseña actual», «Nueva contraseña» y «Repite la nueva contraseña», y toca «Cambiar contraseña». La nueva debe ser distinta de la actual y cumplir los mismos requisitos.

## ¿Puedo cambiar mi correo o mi documento?
No desde la app: en «Perfil» el correo y el documento aparecen sin poder editarse. Si necesitas corregirlos, escribe desde «Necesito ayuda» (ver el artículo de «Necesito ayuda») y una persona de la administración revisará tu caso. El asistente no puede cambiarlos por ti.
