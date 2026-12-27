# Portada editorial

Landing pública (`apps/web/src/landing`). Solo cambia la portada: el resto de la app conserva sus tokens (`styles/tokens.css`).
Stack: React + Vite + CSS propio (sin Tailwind). Costo cero, sin telemetría ni hooks automáticos.

## Estructura
| Archivo | Qué hace |
|---|---|
| `Landing.tsx` | Composición, scroll con inercia (lenis), catálogo, confianza, preguntas, cierre y pie. |
| `editorial/Hero.tsx` | Titular monumental (h1 «El veterinario toca a tu puerta.»), foto real en arco y tarjetas flotantes de ejemplo. |
| `editorial/NavFlotante.tsx` | Píldora flotante con capítulo activo y menú móvil (Base UI Dialog). |
| `editorial/Relato.tsx` | Relato en tres capítulos (reserva, visita, historial) con tarjetas que se apilan al bajar. |
| `editorial/Servicios.tsx` + `ui/TarjetaViva.tsx` | Tarjetas con tilt y spotlight; detalle en modal. |
| `editorial/Planes.tsx` | «Por visita», «Plan Básico» y «Plan Integral» (Recomendado, verde bosque) con selector Por periodo / Anual −15 %. |
| `editorial/Reserva.tsx` + `lib/preferenciaReserva.ts` | Elección de servicio, día y hora antes de crear cuenta; `pages/cliente/Agendar.tsx` la lee una vez (24 h). |
| `editorial/Fondo.tsx` | Fondo con Paper Shaders (WebGL2), cargado aparte. Sin WebGL2 o con movimiento reducido: degradado CSS / frame quieto. |
| `catalogo.ts` | Lee `GET /catalogo/publico`; copia estática de respaldo con los mismos valores que el seed. |

## Identidad
Bosque `#12372a` / `#0c271e`, crema `#f6f1e7`, papel `#fffdf8`, terracota `#c8643f` / `#9f4628`, salvia `#b7c9ae`. Sin amarillos (se retiró el mango de la portada).
Tokens `--e-*` en `editorial/editorial.css`. Los botones llevan terracota oscura `#9f4628` con texto papel (≈ 6,8:1); la terracota clara `#c8643f` solo se usa
como acento (no alcanza 4,5:1 con texto pequeño). Bricolage Grotesque (títulos) e Inter (texto), autoalojadas con `@fontsource-variable` (OFL): cumplen `font-src 'self'`.

## Planes (precios confirmados por el dueño)
| Tarjeta | Por periodo | Anual (pago único, sin renovación automática) |
|---|---|---|
| Por visita | desde el servicio más barato; no cambia | — |
| Plan Básico | $90.000 · 30 días | $918.000 · 365 días (12 veces el Básico) |
| Plan Integral | $330.000 · 90 días (antes $240.000) | $1.122.000 · 365 días (4 veces el Integral) |

Los anuales cuestan 15 % menos que comprar el plan 12 o 4 veces ($90.000 × 12 × 0,85 = $918.000; $330.000 × 4 × 0,85 = $1.122.000).
La API (migración 015, `apps/api/db/migrations/015_planes_anuales.sql`) añade `plan.periodo` e `id_plan_base`; la portada agrupa cada plan por periodo con su anual.
En móvil las tarjetas se apilan con el Integral primero, también en el DOM y en el orden del teclado.
**Compras existentes:** la migración no toca `suscripcion` ni `pago` (ver `apps/api/specs/features/04-suscripciones.md`, «Planes anuales»).

## Librerías
| Librería | Decisión |
|---|---|
| Base UI (MIT) | Incorporada: diálogos, selector de periodo y de servicio (Radio). |
| Motion Primitives (MIT) | Ideas de Tilt y Spotlight reescritas con CSS y variables (sin `motion`, por rendimiento). |
| lenis (MIT) | Scroll con inercia; apagado con movimiento reducido y con un diálogo abierto. |
| Paper Shaders (Apache-2.0) | Fondo animado (`editorial/Fondo.tsx`), ~8 KB gzip. **CSP:** la biblioteca inyecta un `<style>` en línea que `style-src 'self'` bloquea (y Chrome marca incluso uno vacío); `Fondo.tsx` hace que su consulta `style[data-paper-shader]` encuentre un nodo suelto y las reglas necesarias viven en `editorial.css`. No exige `unsafe-eval` ni `blob:`. La CSP no se tocó. |
| shaders.com (MIT) | Alternativa con más efectos (WebGPU). No incorporada. |
| Spline | No: el plan gratis deja marca de agua. |
| Framer | No: es un constructor aparte, no una librería para esta app. |
| React Bits | No: licencia MIT + Commons Clause y no hizo falta. |
| Tailwind, Magic UI, coss ui, Tailark, Kokonut UI, Dice UI, Craftwork | No: no aportan sobre lo anterior o exigen Tailwind/shadcn. |

## Fotografías (ya estaban en el repo; ver `landing/img/FUENTES.txt`)
Todas CC0 1.0, sin atribución obligatoria (se citan igualmente en el pie). WebP, la de móvil de 480 px.
| Archivo | Obra | Autor | URL |
|---|---|---|---|
| `perro-nariz` | Close dog nose | rawpixel | https://www.rawpixel.com/image/6038676/close-dog-nose-free-public-domain-cc0-photo |
| `gato-sofa` | Cat Cute | Sabri Tuzcu | https://stocksnap.io/photo/cat-cute-KKYDNLT7LH |
| `perro-bano` | Animal Dog | Matt Bango | https://stocksnap.io/photo/animal-dog-ZO5GDP2QY1 |
| `perro-espera` | Puppy Animal | Andrew Branch | https://stocksnap.io/photo/puppy-animal-51XVVO87JP |

Son imágenes de referencia, no muestran a clientes, mascotas ni personal de PetCare 360°. **Pendiente del dueño:** fotos propias del servicio (profesional en una casa, mascota atendida).
Las tarjetas «Ejemplo de reserva» e «Historial de Firulais» del héroe y la ficha del relato están rotuladas como ejemplo; no hay testimonios ni cifras inventadas.

## Referencias de calidad
cuberto.com, exoape.com, oryzo.ai y las plantillas de getlayers.ai **no se pudieron ver** desde este entorno: la dirección (tipografía grande, foto real en arco, tarjetas
apiladas, navegación flotante, movimiento sutil) sale del encargo, no de una inspección de esos sitios. No se copió nada de ellos ni de Uberdesigner.

## Rendimiento
Lighthouse 12, móvil (simulado: CPU 4×, 4G lenta), API local, 3 corridas seguidas de la rama frente al build de `main`:
| | Rendimiento | A11y | Buenas prácticas | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `main` | 71 | 100 | 100 | 100 | 5,4 s | 80 ms | 0 |
| Portada editorial (final) | 67–68 | 100 | 100 | 100 | 5,2–5,4 s | 120–230 ms | 0 |

Cambios, uno a uno (rendimiento / TBT; 2–3 corridas cada uno, el ruido de la máquina es de ±5 puntos salvo cuando se indica):
| Cambio | Resultado |
|---|---|
| Punto de partida (motion + Lenis + shader + diálogos de Base UI + montaje por etapas) | 42–43 / 1,0–1,2 s |
| Quitar la biblioteca `motion` de la portada (reveal, imanes, tilt y entradas con CSS + IntersectionObserver; chunk de la portada 194 → 28 KB) | 65–66 / 200–240 ms |
| Portada estática en el chunk principal (sin chunk perezoso) | sin mejora clara y engorda las demás rutas: **descartado** |
| `registerSW.js` diferido | sin mejora (el ruido lo tapa): **descartado** |
| Montaje de la portada sin etapas | peor (44–58 / 0,5–1,3 s): se **mantienen** las etapas |
| Precargar solo Bricolage (no Inter) | 65–66, FCP más lento: **descartado** |
| **Quitar `backdrop-filter` de la navegación** | **67–68 / 120–230 ms**: era la causa de las corridas malas (50–56 / 0,6–0,9 s) |

Además: Lenis solo con puntero fino y ≥ 768 px (scroll nativo en móvil); el shader solo ≥ 768 px, con GPU real, sin «ahorrar datos» y sin movimiento reducido; diálogos de Base UI cargados al usarse;
`html.lp-html` en lugar de `html:has(.lp)`. Las tarjetas se ordenan en el DOM (Integral primero en pantallas angostas), no con `order` de CSS.

**Por qué el LCP no baja de ~5,2 s:** lo fija la estructura compartida de la app, igual que en `main`: el CSS global (99 KB, bloquea el render ≈ 2 s en esta simulación) y el JS de arranque (React + router) antes de que React pinte la foto. Para bajar de 3 s hay que
partir `index.css` por áreas (cliente, operación, personal; ≈ 34 KB) sin alterar el orden de la cascada que usan `tema.css`, `a11y.css` y `movil.css`, o prerrenderizar la portada. Ambos tocan toda la app y quedan como siguiente paso.
Pendiente también: medir en un teléfono real.

## Validación
Ver el PR (CI, E2E y Lighthouse). Pendiente de verificar a mano: lector de pantalla, recorrido completo con teclado en un dispositivo real y rendimiento en un teléfono real.
