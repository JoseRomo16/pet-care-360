# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Cliente (propietario de mascota):** en su casa, desde el teléfono, sin prisa. Registra a sus
  mascotas, agenda una visita a domicilio (veterinario o estilista), contrata planes y consulta qué
  se le hizo a su mascota en cada visita; califica la atención.
- **Personal (médico veterinario, estilista, cuidador…):** en la calle, entre una casa y otra, con
  el teléfono en una mano. Ve su agenda del día, confirma visitas, las marca realizadas o no
  atendidas y registra el tratamiento.
- **Administrador:** en escritorio. Ve la operación del día, gestiona el catálogo (planes y
  servicios) y el equipo de profesionales, revisa todas las citas, atiende las devoluciones y las
  solicitudes de ayuda, y ve las finanzas (ingresos y pago a profesionales).

## Product Purpose

Llevar el cuidado de la mascota a la puerta de la casa: el propietario agenda y el profesional
llega a una hora acordada, y cada visita deja un registro de lo que se hizo. Éxito: agendar una
visita en pocos pasos, que el profesional sepa siempre cuál es su siguiente casa y qué hacer, y que
el historial de cada mascota se construya solo, visita a visita.

## Positioning

Servicio integral a domicilio (salud y estética) que une en una sola app la agenda de quien va a la
casa con la historia clínica y de cuidado que ve el propietario: la visita es el centro, no una
clínica ni un catálogo de productos.

## Operating Context

- Colombia, español (es-CO), zona horaria America/Bogota, precios en COP sin decimales.
- PWA instalable; la misma app sirve a los tres roles con superficies distintas.
- Jornada de atención 08:00–18:00 en franjas de 30 min; el sistema asigna el profesional menos
  cargado entre los elegibles.

## Capabilities and Constraints

- Registro con autorización de tratamiento de datos (Ley 1581 de 2012), inicio de sesión,
  recuperación de contraseña, perfil.
- Mascotas: alta, edición, baja (solo activas agendan o se dan de baja).
- Catálogo de servicios y planes (también anuales); el cliente contrata un plan o paga cada atención con Wompi
  (tarjeta, PSE…); si cancela una atención pagada se genera una devolución que atiende el administrador.
  La pasarela simulada existe solo en desarrollo.
- Citas: Programada → Confirmada → Realizada / No atendida / Cancelada. Realizada solo el día de la
  cita o después. Servicios que requieren veterinario los atiende un médico veterinario; los de
  Estética (baño, peluquería), un estilista.
- Tratamiento registrado por el profesional; calificación única del propietario.
- Correos de confirmación y recordatorio (24 h y 2 h antes, controles y vacunas); «Necesito ayuda» (clientes y
  profesionales escriben desde la app y el administrador responde); cobertura solo en Pasto, con 2 horas de
  anticipación y 30 minutos de traslado entre visitas.
- Fuera de alcance: notificaciones push, rutas optimizadas, app móvil nativa.
- Stack existente: React 19 + Vite + TypeScript, CSS con tokens, API Node/Express + PostgreSQL;
  despliegue Render + Supabase a costo cero (Vercel quedó abandonado; ver `DEPLOYMENT.md`). CSP
  `style-src 'self'`, fuentes autoalojadas.

## Brand Commitments

- Nombre obligatorio: **PETCARE 360°** (se escribe así en marca; «PetCare 360°» en texto corrido).
- Todo lo demás (isotipo, colores, tipografías) puede reemplazarse por completo.
- Preferencia de estilo (elegida por el usuario): el estándar de la categoría de apps de servicio, ejecutado al nivel de Rappi/Uber, Airbnb, Linear/Notion y Apple Salud/Oura. Sin rarezas decorativas.

## Evidence on Hand

- No hay fotos, logo profesional, testimonios ni métricas reales. Todo lo visual se dibuja o se
  genera y se etiqueta como demostración.
- Datos de demostración locales: cliente Laura Gómez con su perro Firulais; profesionales Carlos
  Martínez (veterinario) y Diana Rojas (estilista); 4 servicios y planes de ejemplo.
- No inventar clientes, cifras de uso, precios reales ni reseñas.

## Product Principles

1. La visita a domicilio es el centro de todo: cuándo llega, quién viene, qué se hizo.
2. Cada rol ve primero lo que necesita hacer ahora (próxima visita, siguiente casa, operación de hoy).
3. La mascota tiene historia: cada visita la alimenta y el propietario la puede leer.
4. Confianza antes que adorno: datos claros, estados explícitos, nada que se parezca a una promesa falsa.
5. Debe sostenerse como portafolio y como producto lanzable.

## Accessibility & Inclusion

WCAG 2.2 AA: contraste 4.5:1 en texto, foco visible, objetivos táctiles ≥ 44 px, navegación por
teclado, `prefers-reduced-motion` respetado, el color nunca como único portador de significado.
