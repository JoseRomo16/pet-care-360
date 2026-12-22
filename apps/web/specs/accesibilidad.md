# Auditoría de accesibilidad y rendimiento — web PetCare 360°

Fecha: 2026-12-21/22. Alcance: landing, auth, legales y las pantallas de Cliente, Personal y Administrador, en tema
claro y oscuro. Objetivo: WCAG 2.2 AA, Lighthouse móvil con Rendimiento ≥ 90 (landing y `/acceso`),
Accesibilidad 100, Buenas prácticas ≥ 95, SEO 100.

> **Aviso sobre lectores de pantalla.** No se pudo ejecutar NVDA ni VoiceOver. La revisión de «lector de pantalla» de este
> documento se hizo sobre el árbol de accesibilidad de Chromium (`ariaSnapshot` de Playwright: nombres, roles, estados,
> orden de lectura) y sobre el comportamiento del foco y de las regiones vivas. **Eso reemplaza una revisión estática, no
> equivale a una prueba con un lector real.** La lista manual de la última sección cubre ese hueco.

## 1. Método

| Qué | Cómo |
|---|---|
| Build | Producción (`vite build`, `VITE_API_URL=http://localhost:3000/api/v1`) servida en `:4175` con un servidor estático propio: **brotli**, `Cache-Control` inmutable en `/assets`, SPA fallback y la **CSP de `apps/web/vercel.json`** (única diferencia: `connect-src` añade `http://localhost:3000` para hablar con la API local). Se usó ese servidor y no `vite preview` porque este no comprime ni aplica la CSP. |
| Lighthouse | 13.9.1, API de Node, Chromium 1254 headless. Móvil = emulación por defecto (Moto G, 4G lento, CPU ×4); escritorio = preset desktop. Móvil: 3 ejecuciones por página (se descartan y repiten las que terminan en `NO_FCP`, un fallo de Chrome headless bajo carga). Escritorio: 1. |
| axe | `@axe-core/playwright` (axe-core 4.14.1), etiquetas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` y `best-practice`. 390×844, claro y oscuro. |
| Sesiones | Un solo `POST /auth/login` por rol (cliente, personal, admin); el token se inyectó en `localStorage` de cada contexto. Los datos no se modificaron. |
| Teclado | Scripts Playwright con teclado real (`Tab`, `Enter`, `Space`, `Escape`, `j`/`k`, `/`, `g a`): orden, foco visible (outline computado), trampas, destino del foco tras cambiar de ruta y tras errores. |
| Árbol de accesibilidad | `locator.ariaSnapshot()` de acceso, registro, inicio, nueva mascota, agendar, planes, perfil, panel admin, citas admin y agenda de personal. |
| Tamaños y reflow | Script que mide, por pantalla, objetivos < 44 px (excluye enlaces en línea dentro de texto y casillas) y desbordamiento horizontal a **390, 320 y 640 px** (640 px ≈ 200 % de zoom sobre 1280). |
| Movimiento | `reducedMotion: 'reduce'`: la landing no activa su animación de entrada y no queda ninguna animación en ejecución. |

**Consentimiento.** Al auditar, el usuario demo de Personal (`carlos.vet@vetsur.co`) tenía la pantalla de
re-aceptación. Se auditó antes de aceptarla (axe, claro y oscuro: 0 violaciones; la validación y el foco se
probaron) y después se aceptó **una vez** por la interfaz para poder auditar la agenda. Eso solo escribe filas de
consentimiento (términos y datos personales) de ese usuario. El Cliente ya los tenía aceptados; el Administrador no veía la pantalla.

## 2. Resultados

### 2.1 axe (26 rutas × 2 temas, más la pared de re-aceptación)

| | Antes | Después |
|---|---|---|
| Violaciones totales | 1 (contraste serio) + `region` en 4 pantallas de auth × 2 temas | **0** |

Rutas: `/`, `/acceso`, `/registro`, `/recuperar`, `/activar?token=…`, `/privacidad`, `/terminos`; Cliente: inicio,
mascotas, nueva mascota (con casilla de consentimiento), detalle de mascota, citas, detalle de cita, agendar,
planes, `/cliente/pagos/:ref`, perfil (foto, ajustes, autorizaciones); Personal: agenda, atención de cita, perfil;
Admin: panel, citas, detalle de cita, catálogo, personal, perfil; pared de re-aceptación.

Límites de la cobertura (ver §5): el demo no tiene pagos, así que `/cliente/pagos/:ref` se auditó con una referencia
inexistente (estado de error), no con los estados Aprobado/Pendiente/Rechazado; los pasos 2 y 3 de agendar y el
recorte de foto no se recorrieron con axe.

### 2.2 Lighthouse (puntaje de Rendimiento; A11y / Buenas prácticas / SEO = 100 / 100 / 100 en **todas** las ejecuciones)

Móvil — ejecuciones individuales (mediana entre paréntesis). La máquina estaba compartida con otros procesos
(builds y navegadores de otros agentes), así que hay mucha varianza; los «antes» fueron los más afectados.

| Página | Antes | Después |
|---|---|---|
| `/` landing | 40 / 68 / 49 (49) · LCP 5,2 / 3,6 / 4,7 s · TBT 1 087 ms | 84 / 90 / 78 y 91 / 84 / 79 en dos tandas (84) · LCP 1,3–1,8 s · TBT 380–500 ms |
| `/acceso` | 70 / 73 / 76 (73) · LCP 1,2–1,7 s · TBT 720 ms | 83 / 63* / 90 y 86 / 87 / 87 (87) · LCP 1,4–1,8 s* · TBT 430 ms |
| `/registro` | 54 / 61 (+1 fallida) · LCP 2,9–3,2 s · TBT 1 265 ms | 77 / 70 / 77 · LCP 3,7–4,4 s · TBT 390 ms |
| `/privacidad` | 65 / 69 (+1 fallida) · LCP 1,4–1,8 s | 81 / 84 / 88 · LCP 1,4–2,0 s |

\* una ejecución con LCP de 3,9 s por carga de la máquina.

Escritorio (1 ejecución): landing 79 → 84–91 (tras precargar la foto del baño, ver §4), `/acceso` 87 → 98, `/registro`
51 (un LCP de 11 s por carga de máquina) → 92–96, `/privacidad` 88 → 98.

**Objetivo de Rendimiento ≥ 90 en móvil: no se alcanza de forma consistente.** `/` llegó a 91 y 90 en dos de seis
ejecuciones; `/acceso` a 90 en una de seis y 86–87 en la tanda final. Lo que lo limita ya no es la red (LCP ≈ 1,3–1,8 s)
sino el **tiempo de CPU bajo la emulación ×4**: TBT ≈ 400–500 ms, casi todo parseo y ejecución de React DOM
(218 KB sin comprimir, 68 KB gzip) más el router y TanStack Query. Con la máquina descargada, el rango real probablemente
es 85–95, pero eso no se pudo comprobar aquí. En `/registro` la métrica empeora por el mismo motivo
(el LCP es el bloque de marca de la franja superior, que pinta cuando React termina de renderizar).

### 2.3 Tamaño de JS/CSS (producción, gzip)

| | Antes | Después |
|---|---|---|
| Arranque (HTML + JS + CSS del `<head>`) | 154 KB (un `index.js` de 467 KB sin comprimir) | **128 KB** (347 KB sin comprimir; ahora con las pantallas de auth dentro) |
| Cliente / Personal / Admin | dentro del principal | chunks propios de 11 / 5 / 9 KB gzip |
| Precache del Service Worker | 31 entradas, 939 KiB | 35 entradas, 766 KiB (las fuentes no latinas las excluyó el agente PWA) |

## 3. Defectos encontrados y corregidos

| # | Defecto | Dónde | Corrección |
|---|---|---|---|
| 1 | **Contraste 1,09:1** en tema oscuro: el título «Próxima visita» heredaba la tinta oscura pensada solo para la tarjeta mango. El mismo ámbito afectaba al aviso «En camino». | `styles/tema.css` (inicio del Cliente) | El override de tokens pasó de `.pc-inicio__visita` a `.pc-inicio__visita :is(.pc-visita, .pc-vacio)`. |
| 2 | **Sin gestión de foco al navegar** (SPA): tras pulsar un enlace el foco quedaba en un elemento desaparecido o en el menú; el lector no anunciaba la pantalla nueva. | `App.tsx` | Nuevo `components/FocoRuta.tsx`: al cambiar de ruta pasa el foco al `h1`, sube el scroll, espera el `h1` de pantallas perezosas (MutationObserver ≤ 3 s), respeta un foco que la pantalla ya haya puesto (resumen de errores) y no actúa en la carga inicial ni en cambios de hash. Verificado: portada → registro, atrás, menú del cliente. |
| 3 | `region`: el bloque de marca de acceso/registro/recuperar/activar estaba fuera de cualquier landmark. | `pages/auth/AuthMarco.tsx` | `<aside aria-label="PetCare 360°">`. |
| 4 | `label-content-name-mismatch` (serio): los botones de día de la agenda de Personal tenían `aria-label="domingo, 20 de diciembre"` y texto visible «Dom 20 dic» / «Hoy». | `pages/personal/Agenda.tsx` | Se quitó el `aria-label`; el nombre empieza por el texto visible y añade la fecha completa solo para lectores (WCAG 2.5.3). Se evitó que ese texto escondido ensanchara la página: `.pc-dia { position: relative }`. |
| 5 | Pantallas de detalle sin `h1` cuando la consulta falla (cita, mascota, plan, pago): quedaba solo la alerta de error. | `components/ui.tsx` (`Consulta`), `Citas`, `Mascotas`, `Planes`, `Pagos` | `Consulta` acepta `tituloError` y pinta un `Encabezado`. |
| 6 | Resultado del pago: el paso de «Pendiente» a «Aprobado» (por sondeo) no se anunciaba; el `role="status"` estaba en un párrafo que se desmonta. | `pages/cliente/Pagos.tsx` | El bloque del comprobante va en una región viva estable (`role="status" aria-atomic`). |
| 7 | **Errores de consentimiento sin foco**: en la pared de re-aceptación y en «Registrar mascota», pulsar el botón con la casilla sin marcar mostraba el error en línea pero el foco seguía en el botón y nada se anunciaba. | `components/Consentimientos.tsx`, `pages/cliente/Mascotas.tsx` | El foco va a la primera casilla con error (su `aria-describedby` enlaza el mensaje). Verificado sin enviar datos (0 POST). |
| 8 | Cambio de tema: el aviso era un `role="status"` **dentro** de un botón con `aria-label` (no se anuncia de forma fiable). | `components/BotonTema.tsx` | Región viva hermana, vacía al montar; habla solo tras la acción. Verificado: «Apariencia claro». Sirve también a la variante segmentada del perfil. |
| 9 | Enlaces que abren pestaña nueva (casillas legales, «Política de datos / Términos» en formularios, enlace a la SIC) no lo decían. | `Consentimientos.tsx`, `EnlacesLegales.tsx`, `Privacidad.tsx` | Texto `pc-sr` «(se abre en otra pestaña)». |
| 10 | Objetivos táctiles < 44 px: pestañas (38 px), marca de legales (24 px), índice de legales (32 px), botón hamburguesa de la landing (40 px de ancho por `flex-shrink`). | `styles/a11y.css` (nuevo), `landing/landing.css` | `min-height: var(--pc-touch-min)`; hamburguesa con `flex: none`. Re-medido: 0 objetivos < 44 px y 0 desbordes a 390/320/640 px en todas las pantallas. |

Ya estaba bien y se verificó (no hace falta tocar): enlace «Saltar al contenido» (primer `Tab`, visible, lleva a `main#contenido`),
foco visible en 21 tabulaciones de la landing (outline 2 px; en fondos mango/pino el anillo cambia de color), menú móvil
(`aria-expanded`, `Escape` cierra y devuelve el foco al botón), resumen de errores enlazado en acceso y registro (foco en la
alerta, 10 campos con `aria-invalid` y `aria-describedby` válido), `<html lang="es-CO">`, diálogos nativos `<dialog>` (foco atrapado,
`Escape`, retorno), región viva del aviso (`aria-live` montada desde el inicio y visual `aria-hidden`), pestañas ARIA,
progreso de agendar con `aria-current="step"`, tablas con `caption` y un solo enlace por fila, atajos
(`?` abre la ayuda, `/` va al filtro, `j`/`k` mueven la fila, `Enter` abre, `g a` cambia de sección), `prefers-reduced-motion`.

## 4. Rendimiento: qué se hizo

- **Código por áreas** (`App.tsx`, `src/areas/`): `/cliente/*`, `/personal/*`, `/admin/*` (con su `Layout` y la pared de
  consentimientos), landing, privacidad y términos son chunks perezosos. Acceso, registro, activación y recuperación
  quedan **en el chunk principal a propósito**: pesan ~10 KB y un chunk aparte solo añade un viaje de red antes del
  primer pintado (medido: no mejoraba `/registro`). Marco de carga `pc-ruta-cargando` (mismo fondo, sin salto de diseño).
- **Chunks de terceros** (`vite.config.ts`, `build.rolldownOptions.output.codeSplitting`): `vendor-react`, `vendor-router`,
  `vendor-query`. Cada despliegue que solo cambia código de la app no invalida la caché de esas bibliotecas.
- **Fuentes**: se precargan en el HTML solo los `woff2` latinos de Inter y Bricolage (plugin `precargaFuentes`, nombres con hash
  tomados del bundle); `font-display: swap` ya venía de Fontsource; el precache excluye los subconjuntos no latinos (PWA).
  No se hizo *subsetting* propio: no hace falta con el latino de Fontsource.
- **Cascada de la primera visita** (plugin `precargaRuta` → `/precarga.js`, externo, compatible con la CSP): según la ruta y la
  sesión precarga el chunk de la landing y su CSS, la imagen principal (con `imagesrcset`, `fetchpriority=high`) y, en escritorio,
  la foto del baño; para sesiones iniciadas, el chunk del área del rol. Antes la imagen principal se descubría después de
  descargar y ejecutar todo el JS. Efecto medido: LCP de la landing 3,6–5,2 s → 1,3–1,8 s.
- Imágenes: ya tenían `width/height`, `srcset`, WebP y `loading="lazy"` fuera de la primera pantalla; CLS 0 en todas las páginas medidas.
- PWA: el precache sigue siendo solo el shell estático; el arranque desde el SW no se ve afectado por la carga perezosa
  (los chunks de las áreas están en el precache).

## 5. Pendientes y límites (honestos)

1. **Lectores de pantalla reales sin probar** (NVDA, VoiceOver). Ver la lista de la sección 6.
2. **Rendimiento móvil < 90 de forma consistente** (ver §2.2). Palancas que quedan, de mayor a menor efecto:
   sacar TanStack Query del arranque (≈ 10 KB gzip; hoy `AuthProvider` usa el `QueryClient`, hay que desacoplarlo);
   dividir el CSS por área (97 KB / 15 KB gzip bloqueante) — no se hizo porque `tema.css` debe cargar **después** de
   `app.css`/`cliente.css` y el orden de cascada entre chunks no está garantizado; revisar `unused-css-rules` con cobertura real.
   Y medir en un equipo sin otras cargas o en CI.
3. **Estados no auditados con axe ni teclado**: pago Aprobado/Pendiente/Rechazado (el demo no tiene pagos; el comprobante
   solo se revisó por código y la ruta con referencia inexistente), pasos 2 y 3 de agendar, el diálogo de recorte de foto
   (requiere subir un archivo), y las rutas de error de red.
4. **Validación inconsistente**: acceso/recuperar/activar usan `noValidate` y el resumen de errores propio; los formularios de perfil,
   mascotas y agendar dependen de la validación nativa del navegador (`required`) para los campos vacíos. Es accesible, pero
   el mensaje no es el del resumen enlazado. Conviene unificar.
5. Las filas de las tablas no tienen cabecera de fila (`th scope="row"`); el nombre de la fila se lee celda a celda.
6. El aviso (toast) desaparece a los 3,5 s; su texto queda en la región viva, pero una persona con lector lento podría
   perder el mensaje. Valorar dejarlo más tiempo o repetirlo en el contexto.
7. Contraste y anillo de foco se validaron con axe y con los tokens (turquesa ≥ 4:1 sobre lienzo; `#6FE0C6` en oscuro),
   no con una revisión visual completa del modo de alto contraste de Windows (`forced-colors`).
8. El `robots-txt` de Lighthouse falló una vez bajo carga (SEO 92 en una ejecución); en el resto fue 100.
9. En la API demo se alcanzó el límite de peticiones (429 «Demasiadas peticiones») al repetir auditorías; no es un defecto de la web
   pero conviene tenerlo presente al correr E2E contra la misma API.

## 6. Lista manual: NVDA (Windows, gratuito) y VoiceOver (iOS)

Preparación: NVDA con Firefox o Chrome (`nvaccess.org`); en iPhone, VoiceOver (Ajustes › Accesibilidad) con Safari.
Probar con la app instalada como PWA y en el navegador. Tema claro y oscuro. Anotar la frase exacta que dice el lector.

**1. Crear cuenta (`/registro`)**
- NVDA: `D` entre landmarks; al llegar al formulario debe decir «Crea tu cuenta, encabezado nivel 1». Tabular por los campos: cada uno
  dice su etiqueta y «obligatorio». Enviar vacío: debe leer la alerta «Revisa los datos…» y, con `Enter` sobre un error, ir al campo.
  Casillas de consentimiento: deben leer el texto completo y, si faltan, el error. Los enlaces a términos y política deben
  decir «se abre en otra pestaña».
- VoiceOver: deslizar a la derecha por todo el formulario; deslizar con 3 dedos no debe saltarse contenido. Rotor › Encabezados.

**2. Acceso y recuperación (`/acceso`, `/recuperar`)**
- Debe haber un solo encabezado nivel 1. Enviar vacío y con credenciales erróneas: el lector anuncia el error sin buscar la alerta.
  Probar el administrador de contraseñas del lector/navegador (autocompletar).

**3. Agendar una cita (`/cliente/agendar`)**
- Anuncia «Pasos para programar la cita, lista de 3» y el paso actual («paso actual»). Los botones de mascota y servicio dicen
  «presionado» cuando están elegidos y su duración y precio. Franjas de hora: nombre claro y estado. Al confirmar: «Cita
  programada» por la región viva sin perder el foco.

**4. Nueva mascota con autorización (`/cliente/mascotas/nueva`)**
- Rellenar el nombre y enviar **sin** marcar la casilla: el foco debe saltar a la casilla y leerse «Necesitamos tu autorización para
  registrar a tu mascota». Con la casilla marcada se guarda y el foco va al título de la mascota nueva («… quedó registrado»).

**5. Plan y pago, y perfil (`/cliente/planes`, `/cliente/pagos/:ref`, `/cliente/perfil`)**
- Pago: «Estamos confirmando tu pago» y, al cambiar el estado, el lector anuncia «Plan activado» sin recargar.
- Perfil: «Subir foto» abre el selector del sistema y el diálogo «Ajusta tu foto» atrapa el foco y `Escape` lo cierra devolviendo el
  foco; el botón de apariencia dice «Apariencia: Claro. Cambiar a oscuro» y tras pulsar anuncia «Apariencia oscuro»;
  «Mis autorizaciones» lee el estado de cada una.

Comprobaciones en todos los flujos: «Saltar al contenido» como primer elemento; el foco nunca se pierde al cambiar de pantalla (el lector
lee el título de la pantalla nueva); en el menú del teléfono, `Escape` cierra el menú de la landing y devuelve el foco al botón.

## 7. Archivos tocados

`src/App.tsx`, `src/areas/{comun,AreaCliente,AreaPersonal,AreaAdmin}.tsx` (nuevos), `src/components/FocoRuta.tsx` (nuevo),
`src/components/{BotonTema,Consentimientos,EnlacesLegales,ui}.tsx`, `src/pages/auth/{AuthMarco,Activacion,Acceso}.tsx`,
`src/pages/auth/ReenviarActivacion.tsx` (nuevo, extraído de `Activacion.tsx`), `src/pages/cliente/{Pagos,Citas,Mascotas,Planes}.tsx`,
`src/pages/personal/Agenda.tsx`, `src/pages/legal/Privacidad.tsx`, `src/styles/{tema,a11y}.css` (`a11y.css` nuevo),
`src/index.css`, `src/main.tsx` (un `import`), `src/landing/landing.css`, `vite.config.ts` (plugins `precargaFuentes` y
`precargaRuta` y `build.rolldownOptions.output.codeSplitting`; el bloque de PWA no se tocó).
